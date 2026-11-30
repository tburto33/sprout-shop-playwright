import { expect, test as setup } from '@fixtures';
import { PASSWORD, USERS } from '@data/users';

const STANDARD_USER_STATE = '.auth/standard_user.json';

// Logs in once and stores the session so most specs can skip the login UI.
// The login flow itself is covered separately in login.spec.ts.
setup('authenticate as standard_user', async ({ page, loginPage, inventoryPage }) => {
  await loginPage.goto();
  await loginPage.login(USERS.standard, PASSWORD);

  await expect(page).toHaveURL(/inventory\.html/);
  await expect(inventoryPage.title).toHaveText('Plants');

  await page.context().storageState({ path: STANDARD_USER_STATE });
});
