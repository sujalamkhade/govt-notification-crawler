// src/services/moefCrawler.js

/*
FIRST PRINCIPLE OVERVIEW

Our crawler is an ingestion pipeline:

Internet → HTML → DOM → Extract items → Hash → Deduplicate → Store

Key design goals:
- idempotent (safe to run repeatedly)
- multi-site ready
- resilient to govt site flakiness
- async-safe (no race conditions)
*/

import axios from "axios";
import * as cheerio from "cheerio";
import { generateHash } from "../utils/hash.js";
import { pool } from "../config/db.js";

export async function crawlMoefSite(site) {
  // ================================
  // ⭐ SITE CONFIG (multi-site ready)
  // ================================
  const siteUrl = site.url;
  const siteId = site.id;
  console.log(`🌐 Crawling: ${site.name}`);

  try {
    console.log("🌐 Crawling MOEF...");

    // ================================
    // ⭐ FETCH HTML (hardened request)
    // ================================
    /*
    Govt sites are often unstable.
    We mimic a real browser to reduce 500 errors.
    */

    const response = await axios.get(siteUrl, {
      timeout: 30000,

      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        Connection: "keep-alive",
      },

      // Prevent axios from throwing on 500
      validateStatus: () => true,
    });

    console.log("🔢 Status:", response.status);

    // ================================
    // ⭐ GUARD: skip bad responses
    // ================================
    if (response.status !== 200) {
      console.log("⚠️ Non-200 response, skipping this run");
      return;
    }

    const html = response.data;

    // ================================
    // ⭐ LOAD DOM INTO CHEERIO
    // ================================
    /*
    Cheerio converts raw HTML → queryable DOM.
    Similar mental model to jQuery.
    */
    const $ = cheerio.load(html);

    // ================================
    // ⭐ SELECT NOTIFICATION LINKS
    // ================================
    /*
    From manual inspection, notifications live at:

    .content-box → ul → li → a

    This selector is scoped and stable.
    */
    const items = $(".content-box ul li a");

    console.log("🧾 Found:", items.length, "notifications");

    // ================================
    // ⭐ PROCESS TOP N ITEMS
    // ================================
    /*
    FIRST PRINCIPLE:

    We DO NOT use cheerio.each(async ...)
    because it does not await properly.

    Instead:
    - convert to array
    - use for..of
    - await sequentially

    This guarantees deterministic behavior.
    */

    let newCount = 0;

    const topItems = items.slice(0, 10).toArray(); // adjustable window

    for (const el of topItems) {
      // ----------------------------
      // extract clean title
      // ----------------------------
      const title = $(el).text().replace(/\s+/g, " ").trim();

      // some links may be relative
      const link = $(el).attr("href") || null;

      // ----------------------------
      // create deterministic fingerprint
      // ----------------------------
      const hash = generateHash(title);

      // ============================
      // ⭐ DEDUP CHECK
      // ============================
      /*
      Idempotency rule:

      If hash already exists → skip
      Else → insert new notification
      */

      const exists = await pool.query(
        "SELECT id FROM notifications WHERE hash = $1",
        [hash]
      );

      if (exists.rows.length === 0) {
        // ----------------------------
        // insert new notification
        // ----------------------------
        await pool.query(
          `
          INSERT INTO notifications
          (site_id, title, link, hash)
          VALUES ($1, $2, $3, $4)
          `,
          [siteId, title, link, hash]
        );

        newCount++;
        console.log("🆕 New notification:", title);
      }
    }

    // ================================
    // ⭐ FINAL SUMMARY (after loop!)
    // ================================
    console.log(`✅ Crawl finished. New items: ${newCount}`);
  } catch (err) {
    console.error("❌ Crawl failed:", err.message);
  }
}