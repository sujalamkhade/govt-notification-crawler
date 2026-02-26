/*
FIRST PRINCIPLE

index.js is now a scheduler + orchestrator.

It does NOT run crawl immediately.
It schedules the crawl to run daily at 5 PM.

Flow:

App starts
   ↓
Cron scheduled
   ↓
At 17:00 → runCrawler()
*/
import "dotenv/config";
import cron from "node-cron";
import { pool } from "./config/db.js";
import { crawlMoefSite } from "./services/moefCrawler.js";

async function runCrawler() {
  try {
    console.log("🚀 Starting multi-site crawl...");

    // ================================
    // fetch active sites
    // ================================
    const result = await pool.query(
      "SELECT * FROM sites WHERE is_active = TRUE"
    );

    const sites = result.rows;
    console.log(`📡 Active sites: ${sites.length}`);

    // ================================
    // process each site sequentially
    // ================================
    for (const site of sites) {
      await crawlMoefSite(site);
    }

    console.log("✅ All sites processed");
  } catch (err) {
    console.error("❌ Multi-site crawl failed:", err.message);
  }
}

// ========================================
// ⭐ CRON SCHEDULER — runs daily at 5 PM
// ========================================
cron.schedule("* * * * *", () => {
  console.log("⏰ 5 PM cron triggered");
  runCrawler();
});

console.log("🕓 Scheduler started — waiting for 5 PM...");