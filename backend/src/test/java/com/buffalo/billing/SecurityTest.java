package com.buffalo.billing;

import com.buffalo.billing.model.AppUser;
import com.buffalo.billing.model.Role;
import com.buffalo.billing.repo.UserRepository;
import com.buffalo.billing.service.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class SecurityTest {

    @Autowired MockMvc mvc;
    @Autowired UserService userService;
    @Autowired UserRepository users;

    @BeforeEach
    void users() {
        ready(userService.create("boss", "The Boss", Role.SUPER_ADMIN, "secret1"));
        ready(userService.create("thabo", "Thabo", Role.CASHIER, "secret2"));
    }

    private void ready(AppUser u) {
        u.setMustChangePassword(false);
        users.save(u);
    }

    @Test
    void apiNeedsLogin() throws Exception {
        mvc.perform(get("/api/parts")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/documents")).andExpect(status().isUnauthorized());
    }

    @Test
    void loginWithRightAndWrongPassword() throws Exception {
        mvc.perform(post("/api/auth/login").with(csrf()).param("username", "thabo").param("password", "secret2"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/login").with(csrf()).param("username", "thabo").param("password", "nope"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Wrong username or password"));
    }

    @Test
    void cashierCanSellButNotAdminister() throws Exception {
        var cashier = user("thabo").roles("CASHIER");
        mvc.perform(get("/api/parts").with(cashier)).andExpect(status().isOk());
        mvc.perform(post("/api/parts").with(cashier).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"partNumber\":\"X1\",\"name\":\"X\",\"unitPrice\":10,\"quantity\":1,\"reorderLevel\":0}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/users").with(cashier)).andExpect(status().isForbidden());
        mvc.perform(delete("/api/parts/1").with(cashier).with(csrf())).andExpect(status().isForbidden());
        mvc.perform(put("/api/settings").with(cashier).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminManagesUsers() throws Exception {
        var admin = user("boss").roles("SUPER_ADMIN");
        mvc.perform(get("/api/users").with(admin)).andExpect(status().isOk());
        mvc.perform(post("/api/users").with(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"lerato\",\"fullName\":\"Lerato\",\"role\":\"CASHIER\",\"password\":\"temp123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(true));
    }

    @Test
    void temporaryPasswordMustBeChangedFirst() throws Exception {
        AppUser u = users.findByUsernameIgnoreCase("thabo").orElseThrow();
        u.setMustChangePassword(true);
        var cashier = user("thabo").roles("CASHIER");
        mvc.perform(get("/api/parts").with(cashier)).andExpect(status().isForbidden());
        mvc.perform(get("/api/auth/me").with(cashier)).andExpect(status().isOk());
    }

    @Test
    void disabledUserIsLoggedOut() throws Exception {
        users.findByUsernameIgnoreCase("thabo").orElseThrow().setActive(false);
        mvc.perform(get("/api/parts").with(user("thabo").roles("CASHIER"))).andExpect(status().isUnauthorized());
    }

    @Test
    void writesNeedCsrfToken() throws Exception {
        mvc.perform(post("/api/parts").with(user("boss").roles("SUPER_ADMIN")).contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }
}
