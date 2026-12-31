// Playwright assigns contiguous files to shards; these files are ordered to spread heavy tests.
import { registerEventPageAxeTests } from "./event-page-axe-tests";

registerEventPageAxeTests(0);
