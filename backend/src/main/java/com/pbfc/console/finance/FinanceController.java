package com.pbfc.console.finance;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.pbfc.console.auth.AuthenticatedUser;
import com.pbfc.console.common.ApiException;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class FinanceController {

  private final FinanceService financeService;

  public FinanceController(FinanceService financeService) {
    this.financeService = financeService;
  }

  @GetMapping({"/api/finance-cloud", "/api/finance/snapshot"})
  public ObjectNode get(@AuthenticationPrincipal AuthenticatedUser principal) {
    return financeService
        .load(requireUserId(principal))
        .orElseThrow(() -> new ApiException(404, "snapshot_missing", "云端还没有快照"));
  }

  @RequestMapping(
      value = {"/api/finance-cloud", "/api/finance/snapshot"},
      method = {RequestMethod.PUT, RequestMethod.POST})
  public Map<String, Object> put(
      @AuthenticationPrincipal AuthenticatedUser principal,
      @RequestBody JsonNode body) {
    FinanceService.SavedSnapshot saved = financeService.save(requireUserId(principal), body);
    return Map.of(
        "ok", true,
        "exported_at", saved.exportedAt().toString(),
        "updated_at", saved.updatedAt().toString());
  }

  private static Long requireUserId(AuthenticatedUser principal) {
    if (principal == null) {
      throw new ApiException(401, "unauthorized", "请先登录");
    }
    return principal.id();
  }
}
