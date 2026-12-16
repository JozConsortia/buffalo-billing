package com.buffalo.billing.service;

import com.buffalo.billing.model.AppUser;
import com.buffalo.billing.model.Role;
import com.buffalo.billing.repo.UserRepository;
import com.buffalo.billing.security.CurrentUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class UserService {

    private static final Logger log = LoggerFactory.getLogger(UserService.class);
    private static final int MIN_PASSWORD = 6;

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final String initialAdminPassword;

    public UserService(UserRepository users, PasswordEncoder encoder,
                       @Value("${app.admin.initial-password:admin123}") String initialAdminPassword) {
        this.users = users;
        this.encoder = encoder;
        this.initialAdminPassword = initialAdminPassword;
    }

    /** First start: create the super admin. They must change the password at first login. */
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void createFirstAdmin() {
        if (users.count() > 0) return;
        AppUser admin = new AppUser();
        admin.setUsername("admin");
        admin.setFullName("Super Admin");
        admin.setRole(Role.SUPER_ADMIN);
        admin.setPasswordHash(encoder.encode(initialAdminPassword));
        admin.setMustChangePassword(true);
        users.save(admin);
        log.warn("Created super admin account 'admin' with the initial password. It must be changed at first login.");
    }

    @Transactional(readOnly = true)
    public AppUser current() {
        return users.findByUsernameIgnoreCase(CurrentUser.username())
                .orElseThrow(() -> new NotFoundException("User not found"));
    }

    @Transactional(readOnly = true)
    public List<AppUser> list() {
        return users.findAllByOrderByFullNameAsc();
    }

    @Transactional
    public void recordLogin(String username) {
        users.findByUsernameIgnoreCase(username).ifPresent(u -> u.setLastLoginAt(Instant.now()));
    }

    @Transactional
    public AppUser create(String username, String fullName, Role role, String password) {
        String name = username.trim().toLowerCase();
        if (!name.matches("[a-z0-9._-]{3,50}")) {
            throw new BusinessException("Username must be 3–50 letters or numbers (no spaces)");
        }
        if (users.existsByUsernameIgnoreCase(name)) throw new BusinessException("Username " + name + " is already taken");
        checkPassword(password);
        AppUser u = new AppUser();
        u.setUsername(name);
        u.setFullName(fullName.trim());
        u.setRole(role);
        u.setPasswordHash(encoder.encode(password));
        u.setMustChangePassword(true);
        return users.save(u);
    }

    @Transactional
    public AppUser update(Long id, String fullName, Role role, boolean active) {
        AppUser u = find(id);
        boolean self = u.getUsername().equalsIgnoreCase(CurrentUser.username());
        if (self && (!active || role != u.getRole())) {
            throw new BusinessException("You cannot disable yourself or change your own role");
        }
        boolean losesAdmin = u.getRole() == Role.SUPER_ADMIN && u.isActive() && (role != Role.SUPER_ADMIN || !active);
        if (losesAdmin && users.countByRoleAndActiveTrue(Role.SUPER_ADMIN) <= 1) {
            throw new BusinessException("There must always be at least one active super admin");
        }
        u.setFullName(fullName.trim());
        u.setRole(role);
        u.setActive(active);
        return u;
    }

    /** Admin sets a temporary password; the user must change it at next login. */
    @Transactional
    public AppUser resetPassword(Long id, String password) {
        checkPassword(password);
        AppUser u = find(id);
        u.setPasswordHash(encoder.encode(password));
        u.setMustChangePassword(!u.getUsername().equalsIgnoreCase(CurrentUser.username()));
        return u;
    }

    @Transactional
    public AppUser changeOwnPassword(String currentPassword, String newPassword) {
        AppUser u = users.findByUsernameIgnoreCase(CurrentUser.username())
                .orElseThrow(() -> new NotFoundException("User not found"));
        if (currentPassword == null || !encoder.matches(currentPassword, u.getPasswordHash())) {
            throw new BusinessException("Your current password is not correct");
        }
        checkPassword(newPassword);
        if (encoder.matches(newPassword, u.getPasswordHash())) {
            throw new BusinessException("Choose a password different from the current one");
        }
        u.setPasswordHash(encoder.encode(newPassword));
        u.setMustChangePassword(false);
        return u;
    }

    private AppUser find(Long id) {
        return users.findById(id).orElseThrow(() -> new NotFoundException("User not found"));
    }

    private static void checkPassword(String password) {
        if (password == null || password.length() < MIN_PASSWORD) {
            throw new BusinessException("Password must be at least " + MIN_PASSWORD + " characters");
        }
    }
}
