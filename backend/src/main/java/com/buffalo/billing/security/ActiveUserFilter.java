package com.buffalo.billing.security;

import com.buffalo.billing.model.AppUser;
import com.buffalo.billing.repo.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

/**
 * Runs on every API call of a logged-in user:
 *  - if the admin disabled the account or changed its role, the session ends immediately;
 *  - a user who still has a temporary password can only change it.
 */
class ActiveUserFilter extends OncePerRequestFilter {

    private final UserRepository users;

    ActiveUserFilter(UserRepository users) {
        this.users = users;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith("/api/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            chain.doFilter(req, res);
            return;
        }

        Optional<AppUser> user = users.findByUsernameIgnoreCase(auth.getName());
        String roleNow = user.map(u -> "ROLE_" + u.getRole().name()).orElse("");
        boolean roleChanged = auth.getAuthorities().stream().noneMatch(a -> roleNow.equals(a.getAuthority()));
        if (user.isEmpty() || !user.get().isActive() || roleChanged) {
            HttpSession session = req.getSession(false);
            if (session != null) session.invalidate();
            SecurityContextHolder.clearContext();
            SecurityConfig.json(res, HttpServletResponse.SC_UNAUTHORIZED, "Your account was changed. Please log in again.");
            return;
        }

        String uri = req.getRequestURI();
        if (user.get().isMustChangePassword() && !uri.startsWith("/api/auth/")) {
            SecurityConfig.json(res, HttpServletResponse.SC_FORBIDDEN, "Please choose a new password first");
            return;
        }
        chain.doFilter(req, res);
    }
}
