package com.pbfc.console.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 进程内滑动窗口限流，仅用于注册与管理员重置这类低频入口。
 * 单实例部署够用；将来多实例部署时应换成 Redis 或网关限流。
 */
final class AttemptBudget {

  private static final int MAX_TRACKED_KEYS = 5000;
  private static final Map<String, Deque<Instant>> HITS = new ConcurrentHashMap<>();

  private AttemptBudget() {}

  static boolean tryAcquire(String key, int max, Duration window) {
    Instant now = Instant.now();
    boolean[] allowed = new boolean[1];
    HITS.compute(
        key,
        (ignored, existing) -> {
          Deque<Instant> queue = existing == null ? new ArrayDeque<>() : existing;
          synchronized (queue) {
            prune(queue, now, window);
            if (queue.size() < max) {
              queue.addLast(now);
              allowed[0] = true;
            }
          }
          return queue;
        });
    if (HITS.size() > MAX_TRACKED_KEYS) {
      cleanup(now, window);
    }
    return allowed[0];
  }

  private static void cleanup(Instant now, Duration window) {
    HITS.entrySet().removeIf(entry -> {
      Deque<Instant> queue = entry.getValue();
      synchronized (queue) {
        prune(queue, now, window);
        return queue.isEmpty();
      }
    });
  }

  private static void prune(Deque<Instant> queue, Instant now, Duration window) {
    Instant cutoff = now.minus(window);
    while (!queue.isEmpty() && queue.peekFirst().isBefore(cutoff)) {
      queue.removeFirst();
    }
  }
}
