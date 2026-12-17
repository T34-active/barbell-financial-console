package com.pbfc.console.finance;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.pbfc.console.common.ApiException;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FinanceService {

  /** 与前端 FinanceState 的六个领域一一对应 */
  public static final List<String> DOMAINS =
      List.of("settings", "accounts", "salary", "yuan_gou", "crypto_ops", "loans");

  private static final int MAX_DOMAIN_CHARS = 8 * 1024 * 1024;

  private final FinanceDomainRepository repository;
  private final ObjectMapper objectMapper;

  public FinanceService(FinanceDomainRepository repository, ObjectMapper objectMapper) {
    this.repository = repository;
    this.objectMapper = objectMapper;
  }

  @Transactional(readOnly = true)
  public Optional<ObjectNode> load(Long userId) {
    List<FinanceDomain> rows = repository.findByUserIdOrderByDomainAsc(userId);
    if (rows.isEmpty()) {
      return Optional.empty();
    }

    Map<String, FinanceDomain> byDomain = new HashMap<>();
    for (FinanceDomain row : rows) {
      byDomain.put(row.getDomain(), row);
    }
    for (String domain : DOMAINS) {
      if (!byDomain.containsKey(domain)) {
        throw new ApiException(500, "snapshot_incomplete", "云端快照缺少领域: " + domain);
      }
    }

    ObjectNode root = objectMapper.createObjectNode();
    root.put("version", 1);
    Instant exportedAt =
        rows.stream()
            .map(FinanceDomain::getExportedAt)
            .max(Comparator.naturalOrder())
            .orElse(Instant.EPOCH);
    root.put("exported_at", exportedAt.toString());
    root.put("key", "pbfc-finance");
    root.put("source", "mysql");

    ObjectNode data = root.putObject("data");
    for (String domain : DOMAINS) {
      try {
        data.set(domain, objectMapper.readTree(byDomain.get(domain).getPayload()));
      } catch (JsonProcessingException exception) {
        throw new ApiException(500, "snapshot_corrupted", "云端快照损坏: " + domain);
      }
    }
    return Optional.of(root);
  }

  @Transactional
  public SavedSnapshot save(Long userId, JsonNode body) {
    if (body == null || !body.isObject()) {
      throw new ApiException(400, "invalid_snapshot", "请求体必须是 JSON 对象");
    }
    if (body.path("version").asInt(0) != 1) {
      throw new ApiException(400, "unsupported_version", "只支持 version=1 的快照");
    }

    JsonNode data = body.get("data");
    if (data == null || !data.isObject()) {
      throw new ApiException(400, "invalid_snapshot", "缺少 data 对象");
    }

    JsonNode exportedAtNode = body.get("exported_at");
    if (exportedAtNode == null || !exportedAtNode.isTextual()) {
      throw new ApiException(400, "invalid_snapshot", "exported_at 必须是 ISO 时间字符串");
    }
    Instant exportedAt;
    try {
      exportedAt = Instant.parse(exportedAtNode.asText());
    } catch (DateTimeParseException exception) {
      throw new ApiException(400, "invalid_snapshot", "exported_at 不是合法 ISO 时间");
    }

    Map<String, String> payloads = new HashMap<>();
    for (String domain : DOMAINS) {
      JsonNode domainNode = data.get(domain);
      if (domainNode == null || domainNode.isNull()) {
        throw new ApiException(400, "invalid_snapshot", "缺少领域: " + domain);
      }
      String payload;
      try {
        payload = objectMapper.writeValueAsString(domainNode);
      } catch (JsonProcessingException exception) {
        throw new ApiException(400, "invalid_snapshot", "领域序列化失败: " + domain);
      }
      if (payload.length() > MAX_DOMAIN_CHARS) {
        throw new ApiException(413, "snapshot_too_large", "领域数据过大: " + domain);
      }
      payloads.put(domain, payload);
    }

    Instant now = Instant.now();
    for (String domain : DOMAINS) {
      FinanceDomain row =
          repository.findById(new FinanceDomainId(userId, domain)).orElseGet(FinanceDomain::new);
      row.setUserId(userId);
      row.setDomain(domain);
      row.setPayload(payloads.get(domain));
      row.setExportedAt(exportedAt);
      row.setUpdatedAt(now);
      repository.save(row);
    }
    return new SavedSnapshot(exportedAt, now);
  }

  public record SavedSnapshot(Instant exportedAt, Instant updatedAt) {}
}
