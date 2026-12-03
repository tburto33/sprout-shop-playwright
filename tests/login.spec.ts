import { expect, LOGGED_OUT, test } from '@fixtures';
import { PASSWORD, USERS } from '@data/users';

test.use({ storageState: LOGGED_OUT });

test.describe('Login', { tag: '@regression' }, () => {
  test.beforeEach(async ({ loginPage, ui }) => {
    await loginPage.goto();
    await ui.multiVisAndEnabledCheck([loginPage.username, loginPage.password, loginPage.loginButton]);
  });

  test('standard user can log in', { tag: '@smoke' }, async ({ page, loginPage, inventoryPage, ui }) => {
    await loginPage.login(USERS.standard, PASSWORD);

    await expect(page).toHaveURL(/inventory\.html/);
    await expect(inventoryPage.title).toHaveText('Plants');
    await ui.multiHiddenCheck([loginPage.username, loginPage.password, loginPage.loginButton]);
  });

  const invalidAttempts = [
    { name: 'a missing username', username: '', password: PASSWORD, message: 'Wilted: Username is required' },
    { name: 'a missing password', username: USERS.standard, password: '', message: 'Wilted: Password is required' },
    {
      name: 'a wrong password',
      username: USERS.standard,
      password: 'not_the_password',
      message: 'Wilted: Username and password do not match any user in this service',
    },
    {
      name: 'an unknown user',
      username: 'cactus_user',
      password: PASSWORD,
      message: 'Wilted: Username and password do not match any user in this service',
    },
  ];

  for (const { name, username, password, message } of invalidAttempts) {
    test(`rejects ${name}`, async ({ page, loginPage }) => {
      await loginPage.login(username, password);

      await expect(loginPage.error).toHaveText(message);
      await expect(page).toHaveURL('/');
    });
  }

  test('locked out user sees a lockout message', async ({ page, loginPage }) => {
    await loginPage.login(USERS.lockedOut, PASSWORD);

    await expect(loginPage.error).toHaveText('Wilted: Sorry, this user has been locked out.');
    await expect(page).toHaveURL('/');
  });

  test('error banner can be dismissed', async ({ loginPage }) => {
    await loginPage.login('', '');
    await expect(loginPage.error).toBeVisible();

    await loginPage.errorDismiss.click();

    await expect(loginPage.error).toBeHidden();
  });

  test('protected pages redirect to login with a message', async ({ page, loginPage }) => {
    await page.goto('/inventory.html');

    await expect(page).toHaveURL('/');
    await expect(loginPage.error).toHaveText("Wilted: You can only access '/inventory.html' when you are logged in.");
  });

  test('user can log out from the menu', async ({ page, loginPage, inventoryPage }) => {
    await loginPage.login(USERS.standard, PASSWORD);
    await inventoryPage.logout();

    await expect(page).toHaveURL('/');
    await expect(loginPage.loginButton).toBeVisible();
    expect((await page.context().cookies()).find((c) => c.name === 'session-username')).toBeUndefined();
  });
});
