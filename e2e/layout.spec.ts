// Playwright assigns contiguous files to shards; these files are ordered to spread heavy tests.
import { registerLayoutTests } from "./layout-tests";

registerLayoutTests(0);
