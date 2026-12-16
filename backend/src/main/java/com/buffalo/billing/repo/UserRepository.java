package com.buffalo.billing.repo;

import com.buffalo.billing.model.AppUser;
import com.buffalo.billing.model.Role;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<AppUser, Long> {

    Optional<AppUser> findByUsernameIgnoreCase(String username);

    boolean existsByUsernameIgnoreCase(String username);

    long countByRoleAndActiveTrue(Role role);

    List<AppUser> findAllByOrderByFullNameAsc();
}
