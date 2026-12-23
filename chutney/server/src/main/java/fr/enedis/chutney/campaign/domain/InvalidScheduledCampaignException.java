/*
 * SPDX-FileCopyrightText: 2017-2026 Enedis
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 */

package fr.enedis.chutney.campaign.domain;

/**
 * Thrown when a change would leave a scheduled campaign in an invalid state.
 * To be caught by <b>spring</b> fault-barrier and processed by <b>spring-boot</b> error handler.
 */
@SuppressWarnings("serial")
public class InvalidScheduledCampaignException extends RuntimeException {

    public InvalidScheduledCampaignException(String message) {
        super(message);
    }
}
