package com.flowops.service;

import com.flowops.common.PageRequest;
import com.flowops.common.PagedResponse;
import com.flowops.domain.Models.User;
import com.flowops.repository.EnterpriseStore;
import com.flowops.repository.InMemoryStore;
import com.flowops.service.support.AccessControlService;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static com.flowops.common.PayloadReader.intValue;
import static com.flowops.service.support.DomainSupport.touch;

@Service
public class AdminUserService {
    private final InMemoryStore store;
    private final EnterpriseStore enterpriseStore;
    private final AccessControlService accessControl;

    public AdminUserService(InMemoryStore store, EnterpriseStore enterpriseStore, AccessControlService accessControl) {
        this.store = store;
        this.enterpriseStore = enterpriseStore;
        this.accessControl = accessControl;
    }

    public PagedResponse<User> listUsers(String authorization, Map<String, String> params) {
        accessControl.requireAdmin(authorization);
        String keyword = params.getOrDefault("keyword", "").toLowerCase();
        List<User> users = store.sortedUsers().stream()
            .filter(user -> keyword.isBlank() || user.email.toLowerCase().contains(keyword) || user.nickname.toLowerCase().contains(keyword))
            .toList();
        return PagedResponse.of(users, PageRequest.from(params));
    }

    @Transactional
    public User updateUser(String authorization, long id, Map<String, Object> body) {
        User operator = accessControl.requireAdmin(authorization);
        User user = store.userForUpdate(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        if (body.containsKey("role")) {
            user.role = intValue(body.get("role"), user.role);
        }
        if (body.containsKey("permissions")) {
            user.permissions = intValue(body.get("permissions"), user.permissions);
        }
        touch(user);
        store.saveUser(user);
        enterpriseStore.auditLog(0, "user", user.id, "update_permissions", "更新用户角色或权限: " + user.email, operator.id, operator.nickname);
        return user;
    }

    @Transactional
    public void deleteUser(String authorization, long id) {
        User operator = accessControl.requireAdmin(authorization);
        if (store.lockAndCountUsers() <= 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot delete last user");
        }
        User user = store.userForUpdate(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        store.deleteUser(id);
        enterpriseStore.auditLog(0, "user", id, "delete", "删除用户: " + user.email, operator.id, operator.nickname);
    }
}
