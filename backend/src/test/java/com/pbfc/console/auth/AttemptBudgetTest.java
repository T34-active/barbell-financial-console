package com.pbfc.console.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.Test;

class AttemptBudgetTest {

  @Test
  void blocksAfterMaxWithinWindow() {
    String key = "register|test-" + System.nanoTime();
    Duration window = Duration.ofMinutes(1);

    assertThat(AttemptBudget.tryAcquire(key, 3, window)).isTrue();
    assertThat(AttemptBudget.tryAcquire(key, 3, window)).isTrue();
    assertThat(AttemptBudget.tryAcquire(key, 3, window)).isTrue();
    assertThat(AttemptBudget.tryAcquire(key, 3, window)).isFalse();
  }

  @Test
  void keysHaveIndependentBudgets() {
    Duration window = Duration.ofMinutes(1);
    String first = "register|a-" + System.nanoTime();
    String second = "register|b-" + System.nanoTime();

    assertThat(AttemptBudget.tryAcquire(first, 1, window)).isTrue();
    assertThat(AttemptBudget.tryAcquire(first, 1, window)).isFalse();
    assertThat(AttemptBudget.tryAcquire(second, 1, window)).isTrue();
  }
}
