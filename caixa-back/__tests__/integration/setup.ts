import { config } from "dotenv";

// Runs before each test file's imports: point the app at the test database.
config({ quiet: true });
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ORIGIN = "http://localhost:5175";
// Tests never read the developer's secret or send real e-mails.
delete process.env.AUTH_SECRET;
process.env.MAIL_PROVIDER = "console";
process.env.SIGNUP_ENABLED = "true";
// A fake bot: on, so its rules run, but no call ever leaves the machine (telegramApi's test transport).
process.env.TELEGRAM_BOT_TOKEN = "test-bot-token";
process.env.TELEGRAM_BOT_USERNAME = "crias_test_bot";
process.env.TELEGRAM_WEBHOOK_SECRET = "test-webhook-secret-with-at-least-32-characters";
delete process.env.ANTHROPIC_API_KEY;
