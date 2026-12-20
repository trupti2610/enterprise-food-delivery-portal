import { expect, test } from '@playwright/test';

const BASE_URL = 'http://localhost:4200';

test.describe.serial('TiffinGrid full-stack customer & admin flow', () => {
  const uniqueSuffix = Date.now();
  const customerEmail = `e2e-customer-${uniqueSuffix}@tiffingrid.io`;
  const customerPassword = 'Pass@1234';
  const dropAddress = '221B Residency Road, Suite 4';

  let placedOrderId = '';
  let hiddenDishId = '';

  test('customer registers, filters dishes, adds items to cart, checks out, and sees RECEIVED order', async ({
    page
  }) => {
    await page.goto(BASE_URL);

    // Navigate to signup and register a fresh customer
    await page.getByTestId('nav-signup-link').click();
    await page.getByTestId('signup-name-input').fill('E2E Customer');
    await page.getByTestId('signup-email-input').fill(customerEmail);
    await page.getByTestId('signup-password-input').fill(customerPassword);
    await page.getByTestId('signup-submit-btn').click();

    await expect(page).toHaveURL(/\/menu$/);
    await expect(page.getByTestId('nav-role-badge')).toHaveText('Customer');

    // Wait for menu dishes to load
    const allCards = page.locator('[data-testid^="dish-card-"]');
    await expect(allCards.first()).toBeVisible();

    // Filter dishes by North Indian category (falls back to first non-All chip if missing)
    const northIndianFilter = page.getByTestId('category-filter-north-indian');
    if ((await northIndianFilter.count()) > 0) {
      await northIndianFilter.click();
    } else {
      await page.locator('[data-testid^="category-filter-"]').nth(1).click();
    }

    const firstFilteredCard = allCards.first();
    await expect(firstFilteredCard).toBeVisible();
    const firstDishTestId = await firstFilteredCard.getAttribute('data-testid');
    const firstDishId = (firstDishTestId ?? '').replace('dish-card-', '');
    expect(firstDishId.length).toBeGreaterThan(0);

    // Add first filtered dish with a spice note
    await page.getByTestId(`spice-note-input-${firstDishId}`).fill('medium spice');
    await page.getByTestId(`add-to-cart-btn-${firstDishId}`).click();
    await expect(page.getByTestId('nav-cart-count')).toHaveText('1');

    // Clear category filter and add a second distinct dish
    await page.getByTestId('category-filter-all').click();
    const totalDishes = await allCards.count();
    expect(totalDishes).toBeGreaterThanOrEqual(2);

    let secondDishId = firstDishId;
    for (let i = 0; i < totalDishes; i++) {
      const candidateId = ((await allCards.nth(i).getAttribute('data-testid')) ?? '').replace(
        'dish-card-',
        ''
      );
      if (candidateId && candidateId !== firstDishId) {
        secondDishId = candidateId;
        break;
      }
    }

    await page.getByTestId(`add-to-cart-btn-${secondDishId}`).click();
    await expect(page.getByTestId('nav-cart-count')).toHaveText('2');

    // Go to cart and check out
    await page.getByTestId('nav-cart-link').click();
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.getByTestId('cart-total')).toBeVisible();

    await page.getByTestId('drop-address-input').fill(dropAddress);
    await page.getByTestId('place-order-btn').click();

    // Verify order appears on My Orders with RECEIVED stage
    await expect(page).toHaveURL(/\/orders$/);
    const firstOrderCard = page.locator('[data-testid^="order-card-"]').first();
    await expect(firstOrderCard).toBeVisible();

    const orderTestId = await firstOrderCard.getAttribute('data-testid');
    placedOrderId = (orderTestId ?? '').replace('order-card-', '');
    expect(placedOrderId.length).toBeGreaterThan(0);

    await expect(page.getByTestId(`order-stage-badge-${placedOrderId}`)).toHaveText('RECEIVED');
    await expect(page.getByTestId('nav-cart-count')).toHaveText('0');
  });

  test('admin logs in, marks a dish unavailable, advances order to DISPATCHED, and customer sees update', async ({
    page
  }) => {
    expect(placedOrderId.length).toBeGreaterThan(0);

    // Log in as seeded kitchen admin using the one-click demo helper
    await page.goto(`${BASE_URL}/login`);
    await page.getByTestId('fill-admin-demo-btn').click();
    await page.getByTestId('login-submit-btn').click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByTestId('nav-role-badge')).toHaveText('Admin');

    // Mark an available dish as unavailable in Dish Inventory
    await page.getByTestId('admin-tab-dishes').click();
    const dishCards = page.locator('[data-testid^="admin-dish-card-"]');
    await expect(dishCards.first()).toBeVisible();

    const count = await dishCards.count();
    for (let i = 0; i < count; i++) {
      const card = dishCards.nth(i);
      const id = ((await card.getAttribute('data-testid')) ?? '').replace('admin-dish-card-', '');
      const statusText = (
        await page.getByTestId(`dish-availability-badge-${id}`).textContent()
      )?.trim();
      if (statusText === 'Available') {
        hiddenDishId = id;
        break;
      }
    }
    expect(hiddenDishId.length).toBeGreaterThan(0);

    await page.getByTestId(`edit-dish-btn-${hiddenDishId}`).click();
    await page.getByTestId('dish-form-available').uncheck();
    await page.getByTestId('dish-form-submit').click();
    await expect(page.getByTestId(`dish-availability-badge-${hiddenDishId}`)).toHaveText('Hidden');

    // Switch to Order Dispatch and advance the customer's order to DISPATCHED
    await page.getByTestId('admin-tab-orders').click();
    const orderCard = page.getByTestId(`admin-order-card-${placedOrderId}`);
    await expect(orderCard).toBeVisible();

    await page.getByTestId(`order-stage-select-${placedOrderId}`).selectOption('DISPATCHED');
    await page.getByTestId(`update-stage-btn-${placedOrderId}`).click();
    await expect(page.getByTestId(`admin-order-stage-badge-${placedOrderId}`)).toHaveText(
      'DISPATCHED'
    );

    // Log out and log back in as the customer
    await page.getByTestId('nav-logout-btn').click();
    await expect(page).toHaveURL(/\/menu$/);

    // Confirm the dish marked unavailable is no longer shown on the public menu
    await expect(page.getByTestId(`dish-card-${hiddenDishId}`)).toHaveCount(0);

    await page.getByTestId('nav-login-link').click();
    await page.getByTestId('login-email-input').fill(customerEmail);
    await page.getByTestId('login-password-input').fill(customerPassword);
    await page.getByTestId('login-submit-btn').click();

    await expect(page).toHaveURL(/\/menu$/);
    await page.getByTestId('nav-orders-link').click();
    await expect(page).toHaveURL(/\/orders$/);
    await expect(page.getByTestId(`order-stage-badge-${placedOrderId}`)).toHaveText('DISPATCHED');
  });
});
