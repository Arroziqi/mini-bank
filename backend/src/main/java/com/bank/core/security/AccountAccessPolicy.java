package com.bank.core.security;

import com.bank.core.exception.UnauthorizedOperationException;
import com.bank.core.model.Account;
import com.bank.core.model.Transaction;
import com.bank.core.model.User;
import org.springframework.stereotype.Component;

/**
 * Decides who may act on or read an account. Money movements are restricted to the
 * account owner; admins get read access only.
 */
@Component
public class AccountAccessPolicy {

    public void requireOwner(User user, Account account) {
        if (!isOwner(user, account)) {
            throw new UnauthorizedOperationException("You do not have access to this account");
        }
    }

    public void requireReadAccess(User user, Account account) {
        if (!isAdmin(user) && !isOwner(user, account)) {
            throw new UnauthorizedOperationException("You do not have access to this account");
        }
    }

    public void requireReadAccess(User user, Transaction transaction) {
        if (!isAdmin(user)
                && !isOwner(user, transaction.getSourceAccount())
                && !isOwner(user, transaction.getTargetAccount())) {
            throw new UnauthorizedOperationException("You do not have access to this transaction");
        }
    }

    private boolean isAdmin(User user) {
        return user.getRole() == User.Role.ADMIN;
    }

    private boolean isOwner(User user, Account account) {
        return account != null && account.getUser().getId().equals(user.getId());
    }
}
