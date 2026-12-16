package com.buffalo.billing.security;

import com.buffalo.billing.repo.UserRepository;
import com.buffalo.billing.service.UserService;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.csrf.CsrfException;

import java.io.IOException;

/**
 * Login with username + password (session cookie). Roles:
 *  - SUPER_ADMIN: everything, incl. users, settings and deleting.
 *  - CASHIER: quotations, invoices, parts and stock; no deleting, no users, no settings changes.
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    UserDetailsService userDetailsService(UserRepository users) {
        return username -> users.findByUsernameIgnoreCase(username)
                .map(u -> User.withUsername(u.getUsername())
                        .password(u.getPasswordHash())
                        .roles(u.getRole().name())
                        .disabled(!u.isActive())
                        .build())
                .orElseThrow(() -> new UsernameNotFoundException("Unknown user"));
    }

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, UserRepository users, UserService userService) throws Exception {
        http
            .csrf(csrf -> csrf.spa())
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/auth/login", "/api/auth/csrf").permitAll()
                .requestMatchers("/api/users/**").hasRole("SUPER_ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/settings").hasRole("SUPER_ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/**").hasRole("SUPER_ADMIN")
                .requestMatchers("/api/**").authenticated()
                .anyRequest().permitAll()) // the web page itself (it shows the login screen)
            .formLogin(form -> form
                .loginPage("/")
                .loginProcessingUrl("/api/auth/login")
                .successHandler((req, res, auth) -> {
                    userService.recordLogin(auth.getName());
                    res.setStatus(HttpServletResponse.SC_OK);
                })
                .failureHandler((req, res, ex) -> json(res, HttpServletResponse.SC_UNAUTHORIZED,
                        ex instanceof DisabledException ? "This account has been disabled. Speak to the administrator."
                                : "Wrong username or password")))
            .logout(logout -> logout
                .logoutUrl("/api/auth/logout")
                .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler()))
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint((req, res, e) -> json(res, HttpServletResponse.SC_UNAUTHORIZED, "Please log in"))
                .accessDeniedHandler((req, res, e) -> json(res, HttpServletResponse.SC_FORBIDDEN,
                        e instanceof CsrfException ? "Your session expired. Please refresh the page."
                                : "Only the super admin can do this")))
            .addFilterBefore(new ActiveUserFilter(users), AuthorizationFilter.class);
        return http.build();
    }

    static void json(HttpServletResponse res, int status, String message) throws IOException {
        res.setStatus(status);
        res.setContentType("application/json;charset=UTF-8");
        res.getWriter().write("{\"message\":\"" + message.replace("\"", "'") + "\"}");
    }
}
