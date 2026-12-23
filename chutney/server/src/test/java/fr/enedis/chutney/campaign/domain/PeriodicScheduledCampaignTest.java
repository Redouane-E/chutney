/*
 * SPDX-FileCopyrightText: 2017-2026 Enedis
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 */

package fr.enedis.chutney.campaign.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import fr.enedis.chutney.campaign.domain.PeriodicScheduledCampaign.CampaignExecutionRequest;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class PeriodicScheduledCampaignTest {

    private final LocalDateTime saturday = LocalDateTime.of(2026, 11, 14, 8, 0);
    private final List<CampaignExecutionRequest> requests = List.of(new CampaignExecutionRequest(1L, "title", "", ""));

    @Test
    void should_disable_scheduled_campaign() {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, Frequency.WEEKLY, "ENV", requests);

        PeriodicScheduledCampaign disabled = sc.disable();

        assertThat(disabled.enabled).isFalse();
        assertThat(disabled.nextExecutionDate).isEqualTo(saturday);
    }

    @Test
    void should_not_disable_scheduled_campaign_without_frequency() {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, Frequency.EMPTY, "ENV", requests);

        assertThatThrownBy(sc::disable).isInstanceOf(IllegalArgumentException.class);
    }

    @ParameterizedTest
    @CsvSource({
        "HOURLY, 2026-11-16T10:30, 2026-11-16T11:00",
        "DAILY, 2026-11-16T10:00, 2026-11-17T08:00",
        "WEEKLY, 2026-11-16T10:00, 2026-11-21T08:00",
        "MONTHLY, 2026-11-16T10:00, 2026-12-14T08:00"
    })
    void should_enable_scheduled_campaign_on_its_next_execution(Frequency frequency, LocalDateTime now, LocalDateTime expectedNextExecution) {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, frequency, "ENV", requests, false);

        PeriodicScheduledCampaign enabled = sc.enable(now);

        assertThat(enabled.enabled).isTrue();
        assertThat(enabled.nextExecutionDate).isEqualTo(expectedNextExecution);
    }

    @Test
    void should_keep_next_execution_when_enabled_before_it() {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, Frequency.WEEKLY, "ENV", requests, false);

        PeriodicScheduledCampaign enabled = sc.enable(saturday.minusHours(1));

        assertThat(enabled.enabled).isTrue();
        assertThat(enabled.nextExecutionDate).isEqualTo(saturday);
    }

    @Test
    void should_not_change_already_enabled_scheduled_campaign() {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, Frequency.DAILY, "ENV", requests);

        assertThat(sc.enable(saturday.plusDays(2))).isEqualTo(sc);
    }

    @Test
    void should_reschedule_scheduled_campaign_with_new_date_and_frequency() {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, Frequency.WEEKLY, "ENV", requests);
        LocalDateTime newDate = saturday.plusDays(3).withHour(18);

        PeriodicScheduledCampaign rescheduled = sc.reschedule(newDate, Frequency.DAILY);

        assertThat(rescheduled).isEqualTo(new PeriodicScheduledCampaign(1L, newDate, Frequency.DAILY, "ENV", requests, true));
    }

    @Test
    void should_keep_scheduled_campaign_disabled_when_rescheduled() {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, Frequency.WEEKLY, "ENV", requests, false);

        PeriodicScheduledCampaign rescheduled = sc.reschedule(saturday.plusDays(1), Frequency.HOURLY);

        assertThat(rescheduled).isEqualTo(new PeriodicScheduledCampaign(1L, saturday.plusDays(1), Frequency.HOURLY, "ENV", requests, false));
    }

    @Test
    void should_remove_frequency_of_enabled_scheduled_campaign_when_rescheduled() {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, Frequency.WEEKLY, "ENV", requests);

        assertThat(sc.reschedule(saturday, Frequency.EMPTY).frequency).isEqualTo(Frequency.EMPTY);
        assertThat(sc.reschedule(saturday, null).frequency).isEqualTo(Frequency.EMPTY);
    }

    @Test
    void should_not_remove_frequency_of_disabled_scheduled_campaign() {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, Frequency.WEEKLY, "ENV", requests, false);

        assertThatThrownBy(() -> sc.reschedule(saturday, Frequency.EMPTY)).isInstanceOf(InvalidScheduledCampaignException.class);
        assertThatThrownBy(() -> sc.reschedule(saturday, null)).isInstanceOf(InvalidScheduledCampaignException.class);
    }

    @Test
    void should_not_reschedule_scheduled_campaign_without_date() {
        PeriodicScheduledCampaign sc = new PeriodicScheduledCampaign(1L, saturday, Frequency.WEEKLY, "ENV", requests);

        assertThatThrownBy(() -> sc.reschedule(null, Frequency.DAILY)).isInstanceOf(InvalidScheduledCampaignException.class);
    }
}
