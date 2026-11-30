import { expect, Locator } from '@playwright/test';

export async function multiVisCheck(locators: Locator[]) {
	await Promise.all(locators.map((locator) => expect.soft(locator).toBeVisible()));
}

export async function multiEnabledCheck(locators: Locator[]) {
	await Promise.all(locators.map((locator) => expect.soft(locator).toBeEnabled()));
}

export async function multiDisabledCheck(locators: Locator[]) {
	await Promise.all(locators.map((locator) => expect.soft(locator).toBeDisabled()));
}

export async function multiHiddenCheck(locators: Locator[]) {
	await Promise.all(locators.map((locator) => expect.soft(locator).toBeHidden()));
}

export async function multiVisAndEnabledCheck(locators: Locator[]) {
	await Promise.all(locators.map(async (locator) => {
		await expect.soft(locator).toBeVisible();
		await expect.soft(locator).toBeEnabled();
	}));
}

export async function visAndEnabledCheck(locator: Locator, click?: boolean) {
	await expect(locator).toBeVisible();
	await expect(locator).toBeEnabled();
	if (click) {
		await locator.click();
	}
}