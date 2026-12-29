package com.bank.core.controller;

import com.bank.core.IntegrationTestBase;
import com.bank.core.dto.AuthDto;
import com.bank.core.model.Account;
import com.bank.core.model.User;
import com.bank.core.repository.AccountRepository;
import com.bank.core.repository.UserRepository;
import com.bank.core.security.JwtTokenProvider;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class TransactionControllerTest extends IntegrationTestBase {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtTokenProvider tokenProvider;

    private String userToken;
    private Account userAccount;

    @BeforeEach
    void setUp() throws Exception {
        User user = User.builder()
                .username("testuser")
                .password(passwordEncoder.encode("password123"))
                .email("test@example.com")
                .role(User.Role.CUSTOMER)
                .build();
        userRepository.save(user);

        userAccount = Account.builder()
                .accountNumber("ACC-123456")
                .balance(new BigDecimal("1000.00"))
                .status(Account.Status.ACTIVE)
                .user(user)
                .build();
        accountRepository.save(userAccount);

        AuthDto.LoginRequest loginRequest = AuthDto.LoginRequest.builder()
                .username("testuser")
                .password("password123")
                .build();
        var response = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(loginRequest)))
                .andReturn();
        var responseBody = objectMapper.readTree(response.getResponse().getContentAsString());
        userToken = "Bearer " + responseBody.get("token").asText();
    }

    @Test
    void deposit_shouldIncreaseBalance() throws Exception {
        String requestJson = String.format(
                "{\"sourceAccountNumber\":\"%s\",\"amount\":500}", userAccount.getAccountNumber());

        mockMvc.perform(post("/api/v1/transactions/deposit")
                        .header("Authorization", userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("DEPOSIT"))
                .andExpect(jsonPath("$.status").value("COMPLETED"));
        assertBalance("ACC-123456", "1500.00");
    }

    @Test
    void withdraw_shouldDecreaseBalance() throws Exception {
        String requestJson = String.format(
                "{\"sourceAccountNumber\":\"%s\",\"amount\":300}", userAccount.getAccountNumber());

        mockMvc.perform(post("/api/v1/transactions/withdraw")
                        .header("Authorization", userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("WITHDRAWAL"))
                .andExpect(jsonPath("$.status").value("COMPLETED"));
        assertBalance("ACC-123456", "700.00");
    }

    @Test
    void withdraw_shouldReturn400ForInsufficientBalance() throws Exception {
        String requestJson = String.format(
                "{\"sourceAccountNumber\":\"%s\",\"amount\":5000}", userAccount.getAccountNumber());

        mockMvc.perform(post("/api/v1/transactions/withdraw")
                        .header("Authorization", userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isBadRequest());
    }

    @Test
    void transfer_shouldMoveFunds() throws Exception {
        User targetUser = User.builder()
                .username("targetuser")
                .password(passwordEncoder.encode("password123"))
                .email("target@example.com")
                .role(User.Role.CUSTOMER)
                .build();
        userRepository.save(targetUser);

        Account targetAccount = Account.builder()
                .accountNumber("ACC-789012")
                .balance(new BigDecimal("500.00"))
                .status(Account.Status.ACTIVE)
                .user(targetUser)
                .build();
        accountRepository.save(targetAccount);

        String requestJson = String.format(
                "{\"sourceAccountNumber\":\"%s\",\"targetAccountNumber\":\"ACC-789012\",\"amount\":200}",
                userAccount.getAccountNumber());

        mockMvc.perform(post("/api/v1/transactions/transfer")
                        .header("Authorization", userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("TRANSFER"))
                .andExpect(jsonPath("$.status").value("COMPLETED"));
        assertBalance("ACC-123456", "800.00");
        assertBalance("ACC-789012", "700.00");
    }

    @Test
    void history_shouldReturnPaginatedResults() throws Exception {
        mockMvc.perform(get("/api/v1/transactions/history/" + userAccount.getAccountNumber())
                        .header("Authorization", userToken)
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.size").value(10));
    }

    @Test
    void history_shouldSortNewestFirst() throws Exception {
        postTransaction("deposit", "{\"sourceAccountNumber\":\"ACC-123456\",\"amount\":1}", null).andExpect(status().isOk());
        postTransaction("deposit", "{\"sourceAccountNumber\":\"ACC-123456\",\"amount\":2}", null).andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/transactions/history/ACC-123456")
                        .header("Authorization", userToken)
                        .param("sort", "id,desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].amount").value(2))
                .andExpect(jsonPath("$.content[1].amount").value(1));
    }

    @Test
    void endpoints_shouldReturn401WithoutToken() throws Exception {
        mockMvc.perform(post("/api/v1/transactions/deposit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sourceAccountNumber\":\"ACC-123456\",\"amount\":100}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/transactions/history/ACC-123456"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void withdraw_shouldReturn403ForAnotherUsersAccount() throws Exception {
        createOtherUsersAccount();

        postTransaction("withdraw", "{\"sourceAccountNumber\":\"ACC-789012\",\"amount\":100}", null)
                .andExpect(status().isForbidden());

        assertBalance("ACC-789012", "500.00");
    }

    @Test
    void deposit_shouldReturn403ForAnotherUsersAccount() throws Exception {
        createOtherUsersAccount();

        postTransaction("deposit", "{\"sourceAccountNumber\":\"ACC-789012\",\"amount\":100}", null)
                .andExpect(status().isForbidden());

        assertBalance("ACC-789012", "500.00");
    }

    @Test
    void transfer_shouldReturn403WhenSourceBelongsToAnotherUser() throws Exception {
        createOtherUsersAccount();

        postTransaction("transfer",
                "{\"sourceAccountNumber\":\"ACC-789012\",\"targetAccountNumber\":\"ACC-123456\",\"amount\":100}", null)
                .andExpect(status().isForbidden());

        assertBalance("ACC-789012", "500.00");
        assertBalance("ACC-123456", "1000.00");
    }

    @Test
    void transfer_shouldDebitOnceWhenIdempotencyKeyIsRetried() throws Exception {
        createOtherUsersAccount();
        String body = "{\"sourceAccountNumber\":\"ACC-123456\",\"targetAccountNumber\":\"ACC-789012\",\"amount\":100}";

        postTransaction("transfer", body, "retry-key").andExpect(status().isOk());
        postTransaction("transfer", body, "retry-key").andExpect(status().isOk());

        assertBalance("ACC-123456", "900.00");
        assertBalance("ACC-789012", "600.00");
    }

    @Test
    void transactionDetails_shouldBeVisibleOnlyToParticipantsAndAdmins() throws Exception {
        createOtherUsersAccount();
        createUser("stranger", User.Role.CUSTOMER);
        createUser("boss", User.Role.ADMIN);
        String body = "{\"sourceAccountNumber\":\"ACC-123456\",\"targetAccountNumber\":\"ACC-789012\",\"amount\":100}";
        String response = postTransaction("transfer", body, "shared-key")
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String url = "/api/v1/transactions/" + objectMapper.readTree(response).get("id").asLong();

        mockMvc.perform(get(url).header("Authorization", userToken)).andExpect(status().isOk());
        mockMvc.perform(get(url).header("Authorization", tokenFor("targetuser"))).andExpect(status().isOk());
        mockMvc.perform(get(url).header("Authorization", tokenFor("boss"))).andExpect(status().isOk());
        mockMvc.perform(get(url).header("Authorization", tokenFor("stranger"))).andExpect(status().isForbidden());

        // Replaying someone else's idempotency key must not return their transfer
        mockMvc.perform(post("/api/v1/transactions/transfer")
                        .header("Authorization", tokenFor("stranger"))
                        .header("Idempotency-Key", "shared-key")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isForbidden());
    }

    @Test
    void history_shouldReturn403ForAnotherUsersAccount() throws Exception {
        createOtherUsersAccount();

        mockMvc.perform(get("/api/v1/transactions/history/ACC-789012")
                        .header("Authorization", userToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void accountLookup_shouldNotRevealBalance() throws Exception {
        createOtherUsersAccount();

        mockMvc.perform(get("/api/v1/accounts/lookup/ACC-789012")
                        .header("Authorization", userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.holderName").value("targetuser"))
                .andExpect(jsonPath("$.balance").isEmpty());
    }

    private ResultActions postTransaction(String action, String body, String idempotencyKey) throws Exception {
        var request = post("/api/v1/transactions/" + action)
                .header("Authorization", userToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body);
        if (idempotencyKey != null) {
            request.header("Idempotency-Key", idempotencyKey);
        }
        return mockMvc.perform(request);
    }

    private User createUser(String username, User.Role role) {
        return userRepository.save(User.builder()
                .username(username)
                .password(passwordEncoder.encode("password123"))
                .email(username + "@example.com")
                .role(role)
                .build());
    }

    private void createOtherUsersAccount() {
        accountRepository.save(Account.builder()
                .accountNumber("ACC-789012")
                .balance(new BigDecimal("500.00"))
                .status(Account.Status.ACTIVE)
                .user(createUser("targetuser", User.Role.CUSTOMER))
                .build());
    }

    private String tokenFor(String username) {
        User user = userRepository.findByUsername(username).orElseThrow();
        return "Bearer " + tokenProvider.generateToken(
                new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities()));
    }

    private void assertBalance(String accountNumber, String expected) {
        BigDecimal balance = accountRepository.findByAccountNumber(accountNumber).orElseThrow().getBalance();
        assertEquals(0, new BigDecimal(expected).compareTo(balance), "balance of " + accountNumber + " was " + balance);
    }
}
