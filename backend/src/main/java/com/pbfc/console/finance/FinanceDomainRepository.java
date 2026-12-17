package com.pbfc.console.finance;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FinanceDomainRepository extends JpaRepository<FinanceDomain, FinanceDomainId> {

  List<FinanceDomain> findByUserIdOrderByDomainAsc(Long userId);
}
