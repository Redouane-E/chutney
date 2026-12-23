/*
 * SPDX-FileCopyrightText: 2017-2026 Enedis
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 */

import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { Campaign, Dataset, Environment } from '@core/model';
import { CampaignService, DataSetService, EnvironmentService } from '@core/services';
import { CampaignExecutionRequest, CampaignScheduling } from '@core/model/campaign/campaign-scheduling.model';
import { CampaignSchedulingService } from '@core/services/campaign-scheduling.service';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { NgbDatepickerConfig, NgbDateStruct, NgbTimepickerConfig, NgbTimeStruct } from '@ng-bootstrap/ng-bootstrap';
import { NgbDate } from '@ng-bootstrap/ng-bootstrap/datepicker/ngb-date';
import { NgbTime } from '@ng-bootstrap/ng-bootstrap/timepicker/ngb-time';
import { FREQUENCY } from '@core/model/campaign/FREQUENCY';
import { IDropdownSettings } from 'ng-multiselect-dropdown';
import { DROPDOWN_SETTINGS, DropdownSettings } from '@core/model/dropdown-settings';
import { ListItem } from 'ng-multiselect-dropdown/multiselect.model';
import { TranslateService } from '@ngx-translate/core';
import { finalize, Subject, takeUntil } from 'rxjs';

@Component({
    selector: 'chutney-campaign-scheduling',
    templateUrl: './campaign-scheduling.component.html',
    styleUrls: ['./campaign-scheduling.component.scss'],
    standalone: false
})
export class CampaignSchedulingComponent implements OnInit, OnDestroy {

    scheduledCampaigns: Array<CampaignScheduling> = [];
    form: FormGroup;
    editForm: FormGroup;
    editedId: number = null;
    editSubmitted = false;
    savingEdit = false;
    errorMessage: string;
    submitted: boolean;
    frequencies = Object.values(FREQUENCY);
    campaigns: Array<Campaign> = [];
    environments: Array<Environment> = [];
    model: NgbDateStruct;

    datasets: ListItem[] = [];
    datasetsSelected: Array<{"campaign": Campaign, "dataset": ListItem}> = [];
    jirasSelected: Array<{"campaign": Campaign, "jira": string}> = [];
    datasetDropdownSettings: IDropdownSettings;
    EMPTY_DATASET = {"id": "", "text": ""};

    private unsubscribeSub$: Subject<void> = new Subject();

    constructor(private campaignSchedulingService: CampaignSchedulingService,
                private campaignService: CampaignService,
                private environmentService: EnvironmentService,
                private formBuilder: FormBuilder,
                private configTime: NgbTimepickerConfig,
                private configDate: NgbDatepickerConfig,
                @Inject(DROPDOWN_SETTINGS) public dropdownSettings: IDropdownSettings,
                private translate: TranslateService,
                private datasetService: DataSetService

    ) {
        dropdownSettings.textField = 'title'
        this.datasetDropdownSettings = new DropdownSettings(translate)
        this.datasetDropdownSettings.textField = 'text'

        this.configTime.spinners = false;
        const currentDate = new Date();
        this.configDate.minDate = {
            year: currentDate.getFullYear(),
            month: currentDate.getMonth() + 1,
            day: currentDate.getDate()
        };
        this.configDate.maxDate = {year: currentDate.getFullYear() + 1, month: 12, day: 31};
    }

    ngOnInit() {
        this.datasetDropdownSettings = {...this.datasetDropdownSettings, singleSelection: true}

        this.environmentService.list()
            .pipe(takeUntil(this.unsubscribeSub$))
            .subscribe({
                next: (res) => this.environments = res,
                error: (error) => this.errorMessage = 'Cannot get environment list - ' + error
            });

        this.datasetService.findAll()
            .pipe(takeUntil(this.unsubscribeSub$))
            .subscribe((res: Array<Dataset>) => {
                this.datasets = res.map(dataset => {
                    return {"id": dataset.id, "text": dataset.name}
                });
            });

        this.campaignService.findAllCampaigns()
            .pipe(takeUntil(this.unsubscribeSub$))
            .subscribe({
                next: (res) => this.campaigns = res,
                error: (error) => this.errorMessage = 'Cannot get campaign list - ' + error
            });

        this.loadSchedulingCampaign();

        this.form = this.formBuilder.group({
            selectedCampaigns: [[], Validators.required],
            date: ['', Validators.required],
            time: ['', Validators.required],
            frequency: [''],
            environment: ['']
        });

        this.editForm = this.formBuilder.group({
            date: [null, Validators.required],
            time: [null, Validators.required],
            frequency: [null]
        });
    }

    ngOnDestroy(): void {
        this.unsubscribeSub$.next();
        this.unsubscribeSub$.complete();
    }

    create() {
        this.submitted = true;
        const formValue = this.form.value;
        if (this.form.invalid) {
            return;
        }

        const date: NgbDate = formValue['date'];
        const time: NgbTime = formValue['time'];
        const campaignList: Array<Campaign> = this.form.get('selectedCampaigns').value;
        const dateTime = this.toSchedulingDate(date, time);
        const frequency: FREQUENCY = formValue['frequency'];
        const environment: string = formValue['environment'];

        const campaignExecutionRequests: CampaignExecutionRequest[] = campaignList.map((campaign, index) => {
            const dataset = this.datasetsSelected[index];  // Assurez-vous que les listes ont la même longueur et que l'index est valide
            const jira = this.jirasSelected[index];

            return {
                campaignId: campaign.id,
                campaignTitle: campaign.title,
                datasetId: dataset.dataset?.id.toString() || "", // On utilise une valeur par défaut (""), au cas où `dataset.dataset?.id` soit `undefined`
                jiraId: jira?.jira || ""
            };
        });

        const schedulingCampaign: CampaignScheduling = {
            schedulingDate: dateTime,
            frequency: frequency,
            environment: environment,
            campaignExecutionRequest: campaignExecutionRequests
        };

        this.campaignSchedulingService.create(schedulingCampaign)
            .pipe(takeUntil(this.unsubscribeSub$))
            .subscribe({
                next: () => {
                    this.loadSchedulingCampaign();
                    this.form.reset();
                },
                error: (error) => {
                    this.errorMessage = 'Cannot create - ' + error;
                }
            });

        this.datasetsSelected = [];
        this.jirasSelected = [];
        this.submitted = false;
    }

    delete(id: number) {
        this.campaignSchedulingService.delete(id)
            .pipe(takeUntil(this.unsubscribeSub$))
            .subscribe({
                next: () => {
                    this.loadSchedulingCampaign();
                },
                error: (error) => {
                    this.errorMessage = 'Cannot delete - ' + error;
                }
            });
    }

    startEdit(scheduledCampaign: CampaignScheduling) {
        // The server sends a date without time zone, read as local time (same as the list display)
        const schedulingDate = new Date(scheduledCampaign.schedulingDate);
        this.editForm.reset({
            date: {
                year: schedulingDate.getFullYear(),
                month: schedulingDate.getMonth() + 1,
                day: schedulingDate.getDate()
            },
            time: {
                hour: schedulingDate.getHours(),
                minute: schedulingDate.getMinutes(),
                second: 0
            },
            frequency: scheduledCampaign.frequency || null
        });
        this.editSubmitted = false;
        this.editedId = scheduledCampaign.id;
    }

    cancelEdit() {
        this.editedId = null;
        this.editSubmitted = false;
    }

    saveEdit(scheduledCampaign: CampaignScheduling) {
        this.editSubmitted = true;
        if (this.editForm.invalid || this.savingEdit) {
            return;
        }

        const formValue = this.editForm.value;
        const dateTime = this.toSchedulingDate(formValue['date'], formValue['time']);
        const frequency: FREQUENCY = formValue['frequency'];

        this.savingEdit = true;
        this.campaignSchedulingService.reschedule(scheduledCampaign.id, dateTime, frequency)
            .pipe(
                takeUntil(this.unsubscribeSub$),
                finalize(() => this.savingEdit = false)
            )
            .subscribe({
                next: () => {
                    this.errorMessage = null;
                    this.cancelEdit();
                    this.loadSchedulingCampaign();
                },
                error: (error) => {
                    const reason = typeof error?.error === 'string' && error.error ? error.error : (error?.message || error);
                    this.errorMessage = 'Cannot update - ' + reason;
                    this.loadSchedulingCampaign();
                }
            });
    }

    toggle(scheduledCampaign: CampaignScheduling, enabledSwitch: HTMLInputElement) {
        const request = enabledSwitch.checked
            ? this.campaignSchedulingService.enable(scheduledCampaign.id)
            : this.campaignSchedulingService.disable(scheduledCampaign.id);
        enabledSwitch.disabled = true;
        request
            .pipe(
                takeUntil(this.unsubscribeSub$),
                finalize(() => enabledSwitch.disabled = false)
            )
            .subscribe({
                next: () => {
                    this.loadSchedulingCampaign();
                },
                error: (error) => {
                    this.errorMessage = 'Cannot update - ' + error;
                    enabledSwitch.checked = scheduledCampaign.enabled;
                    this.loadSchedulingCampaign();
                }
            });
    }

    selectCampaign(campaign: Campaign) {
        this.datasetsSelected.push({campaign: campaign, dataset: this.EMPTY_DATASET});
        this.jirasSelected.push({campaign: campaign, jira: ""});
    }

    unselectCampaign(campaign: Campaign) {
        const selectedCampaigns = this.form.get('selectedCampaigns').value.filter( (c: Campaign) => c.id !== campaign.id);
        this.form.get('selectedCampaigns').setValue([...selectedCampaigns]);

        const index = this.datasetsSelected.findIndex(elt => elt.campaign.id === campaign.id)
        this.datasetsSelected.splice(index, 1);
    }

    private loadSchedulingCampaign() {
        this.campaignSchedulingService.findAll()
            .pipe(takeUntil(this.unsubscribeSub$))
            .subscribe({
                next: (res) => {
                    this.scheduledCampaigns = res;
                    if (this.editedId !== null && !res.some(sc => sc.id === this.editedId)) {
                        this.cancelEdit();
                    }
                },
                error: (error) => {
                    this.errorMessage = 'Cannot get scheduled campaigns - ' + error;
                }
            });
    }

    private toSchedulingDate(date: NgbDateStruct, time: NgbTimeStruct): Date {
        const dateTime = new Date(date.year, date.month - 1, date.day, time.hour, time.minute, 0, 0);
        dateTime.setHours(time.hour - dateTime.getTimezoneOffset() / 60);
        return dateTime;
    }

    selectDataset(toAdd: ListItem, campaign: Campaign) {
        const foundelt = this.datasetsSelected.find(elt => elt.campaign.id === campaign.id)
        foundelt.dataset = toAdd;
    }

    unselectDataset(toRemove: Campaign) {
        const foundelt = this.datasetsSelected.find(elt => elt.campaign.id === toRemove.id)
        foundelt.dataset = this.EMPTY_DATASET;
    }

    selectJira(toAdd: Event, campaign: Campaign) {
        const newValue = (toAdd.target as HTMLInputElement).value;
        const foundElement = this.jirasSelected.find(elt => elt.campaign.id === campaign.id)
        foundElement.jira = newValue;
    }

    // convenience getter for easy access to form fields
    get f() {
        return this.form.controls;
    }

    get ef() {
        return this.editForm.controls;
    }
}
