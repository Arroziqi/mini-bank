package com.bank.core;

import com.bank.core.service.TokenBlacklistService;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

/**
 * Integration tests commit their data instead of rolling back: audit logs are written in a
 * separate transaction (REQUIRES_NEW), which cannot see users from an uncommitted test
 * transaction. Tables are therefore emptied before each test.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class IntegrationTestBase {

    private static final List<String> TABLES = List.of(
            "ledger_entries", "ledger_transactions", "outbox_events",
            "transactions", "audit_logs", "accounts", "users");

    /** Backed by Redis in production; mocked so tests need no running Redis. */
    @MockBean
    protected TokenBlacklistService tokenBlacklistService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void cleanDatabase() {
        TABLES.forEach(table -> jdbcTemplate.update("DELETE FROM " + table));
    }
}
