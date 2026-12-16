package com.buffalo.billing.web;

import com.buffalo.billing.model.AppUser;
import com.buffalo.billing.model.Role;
import com.buffalo.billing.service.UserService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final UserService users;

    public AuthController(UserService users) {
        this.users = users;
    }

    public record UserResponse(Long id, String username, String fullName, Role role, boolean active,
                               boolean mustChangePassword, Instant lastLoginAt) {
        static UserResponse of(AppUser u) {
            return new UserResponse(u.getId(), u.getUsername(), u.getFullName(), u.getRole(), u.isActive(),
                    u.isMustChangePassword(), u.getLastLoginAt());
        }
    }

    public record ChangePasswordRequest(String currentPassword, @NotBlank String newPassword) {}

    public record NewUserRequest(
            @NotBlank(message = "Username is required") String username,
            @NotBlank(message = "Full name is required") @Size(max = 120) String fullName,
            @NotNull Role role,
            @NotBlank(message = "Temporary password is required") String password) {}

    public record UpdateUserRequest(
            @NotBlank(message = "Full name is required") @Size(max = 120) String fullName,
            @NotNull Role role,
            boolean active) {}

    public record ResetPasswordRequest(@NotBlank(message = "Password is required") String password) {}

    // ---------- own account ----------

    /** Makes sure the browser has a CSRF cookie before it posts the login form. */
    @GetMapping("/auth/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken());
    }

    @GetMapping("/auth/me")
    public UserResponse me() {
        return UserResponse.of(users.current());
    }

    @PostMapping("/auth/password")
    public UserResponse changePassword(@Valid @RequestBody ChangePasswordRequest req) {
        return UserResponse.of(users.changeOwnPassword(req.currentPassword(), req.newPassword()));
    }

    // ---------- user management (super admin only, see SecurityConfig) ----------

    @GetMapping("/users")
    public List<UserResponse> list() {
        return users.list().stream().map(UserResponse::of).toList();
    }

    @PostMapping("/users")
    public UserResponse create(@Valid @RequestBody NewUserRequest req) {
        return UserResponse.of(users.create(req.username(), req.fullName(), req.role(), req.password()));
    }

    @PutMapping("/users/{id}")
    public UserResponse update(@PathVariable Long id, @Valid @RequestBody UpdateUserRequest req) {
        return UserResponse.of(users.update(id, req.fullName(), req.role(), req.active()));
    }

    @PostMapping("/users/{id}/reset-password")
    public UserResponse resetPassword(@PathVariable Long id, @Valid @RequestBody ResetPasswordRequest req) {
        return UserResponse.of(users.resetPassword(id, req.password()));
    }
}
