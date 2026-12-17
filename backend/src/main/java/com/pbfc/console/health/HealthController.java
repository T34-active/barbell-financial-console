package com.pbfc.console.health;

import java.time.Instant;
import java.util.Map;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

  private final JdbcTemplate jdbcTemplate;

  public HealthController(JdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  @GetMapping("/api/health")
  public ResponseEntity<Map<String, Object>> health() {
    try {
      jdbcTemplate.queryForObject("select 1", Integer.class);
      return ResponseEntity.ok(
          Map.of("status", "ok", "database", "up", "time", Instant.now().toString()));
    } catch (DataAccessException exception) {
      return ResponseEntity.status(503)
          .body(Map.of("status", "down", "database", "down", "time", Instant.now().toString()));
    }
  }
}
