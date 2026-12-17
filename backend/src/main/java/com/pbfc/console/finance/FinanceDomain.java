package com.pbfc.console.finance;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "finance_domain")
@IdClass(FinanceDomainId.class)
public class FinanceDomain {

  @Id
  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Id
  @Column(nullable = false, length = 32)
  private String domain;

  @Column(nullable = false, columnDefinition = "LONGTEXT")
  private String payload;

  @Column(name = "exported_at", nullable = false)
  private Instant exportedAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  public Long getUserId() {
    return userId;
  }

  public void setUserId(Long userId) {
    this.userId = userId;
  }

  public String getDomain() {
    return domain;
  }

  public void setDomain(String domain) {
    this.domain = domain;
  }

  public String getPayload() {
    return payload;
  }

  public void setPayload(String payload) {
    this.payload = payload;
  }

  public Instant getExportedAt() {
    return exportedAt;
  }

  public void setExportedAt(Instant exportedAt) {
    this.exportedAt = exportedAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }
}
