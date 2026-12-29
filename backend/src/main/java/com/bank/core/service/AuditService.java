package com.bank.core.service;

import com.bank.core.model.AuditLog;
import com.bank.core.model.User;
import com.bank.core.repository.AuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    private final AuditLogRepository auditLogRepository;

    /**
     * Joins the caller's transaction, so an entry exists only if the change it describes was committed.
     * REQUIRES_NEW would need a second connection while the caller still holds row locks: enough
     * simultaneous transfers then use up the pool and wait for each other until they time out.
     */
    @Transactional
    public void log(String action, String details, User user) {
        AuditLog auditLog = AuditLog.builder()
                .action(action)
                .details(details)
                .user(user)
                .build();
        auditLogRepository.save(auditLog);

        log.debug("Audit log created: action={}, user={}, details={}", action,
                user != null ? user.getUsername() : "system", details);
    }
}
