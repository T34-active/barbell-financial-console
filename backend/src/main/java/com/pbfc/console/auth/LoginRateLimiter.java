package com.pbfc.console.auth;

import com.pbfc.console.config.AppProperties;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

@Component
public class LoginRateLimiter {

  private static final int MAX_TRACKED_KEYS = 5000;

  private final int maxAttempts;
  private final Duration window;
  private final Map<String, Deque<Instant>> failures = new ConcurrentHashMap<>();

  public LoginRateLimiter(AppProperties properties) {
    AppProperties.Login login = properties.login();
    this.maxAttempts = login == null || login.maxAttempts() <= 0 ? 5 : login.maxAttempts();
    this.window = login == null || login.window() == null
        ? Duration.ofMinutes(10)
        : login.window();
  }

  public boolean isBlocked(String key) {
    Deque<Instant> queue = failures.get(key);
    if (queue == null) {
      return false;
    }
    synchronized (queue) {
      prune(queue, Instant.now());
      return queue.size() >= maxAttempts;
    }
  }

  public void recordFailure(String key) {
    Instant now = Instant.now();
    failures.compute(key, (ignored, existing) -> {
      Deque<Instant> queue = existing == null ? new ArrayDeque<>() : existing;
      synchronized (queue) {
        prune(queue, now);
        queue.addLast(now);
      }
      return queue;
    });
    if (failures.size() > MAX_TRACKED_KEYS) {
      cleanup(now);
    }
  }

  public void reset(String key) {
    failures.remove(key);
  }

  public long retryAfterSeconds(String key) {
    Instant now = Instant.now();
    Deque<Instant> queue = failures.get(key);
    if (queue == null) {
      return 0;
    }
    synchronized (queue) {
      prune(queue, now);
      Instant oldest = queue.peekFirst();
      if (oldest == null) {
        return 0;
      }
      return Math.max(1, Duration.between(now, oldest.plus(window)).toSeconds());
    }
  }

  private void cleanup(Instant now) {
    failures.entrySet().removeIf(entry -> {
      Deque<Instant> queue = entry.getValue();
      synchronized (queue) {
        prune(queue, now);
        return queue.isEmpty();
      }
    });
  }

  private void prune(Deque<Instant> queue, Instant now) {
    Instant cutoff = now.minus(window);
    while (!queue.isEmpty() && queue.peekFirst().isBefore(cutoff)) {
      queue.removeFirst();
    }
  }
}
