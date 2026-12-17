package com.pbfc.console.finance;

import java.io.Serializable;
import java.util.Objects;

public class FinanceDomainId implements Serializable {

  private Long userId;
  private String domain;

  public FinanceDomainId() {}

  public FinanceDomainId(Long userId, String domain) {
    this.userId = userId;
    this.domain = domain;
  }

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

  @Override
  public boolean equals(Object other) {
    if (this == other) {
      return true;
    }
    if (!(other instanceof FinanceDomainId that)) {
      return false;
    }
    return Objects.equals(userId, that.userId) && Objects.equals(domain, that.domain);
  }

  @Override
  public int hashCode() {
    return Objects.hash(userId, domain);
  }
}
