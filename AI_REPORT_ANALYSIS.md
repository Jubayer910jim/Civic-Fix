# AI report analysis setup

Civic Fix automatically sends each newly submitted report to Groq from the Node server. Admins can still retry a failed analysis or re-run analysis from a report's details. Results are available in the admin portal; AI never changes a report's status.

## Enable it

1. Create an API key in the [Groq Console](https://console.groq.com/keys).
2. In the project root, add these lines to `.env` (keep the key out of the Expo app and out of Git):

   ```env
   GROQ_API_KEY=your_key_here
   GROQ_MODEL=qwen/qwen3.8-27b
   ```

3. Run the updated `civic_fix_admin_migration.sql` in phpMyAdmin with the `civic_fix` database selected. It adds the AI institution and duplicate candidate fields and creates the admin-confirmed duplicate group tables.
4. Restart the Node server. New reports are analyzed automatically after submission. To process older or stuck reports, use **Analyze older and stuck reports** in the Admin AI Review panel; it queues up to 50 reports per click and processes them one at a time. The report text, institution directory, prior report candidates, and up to three eligible uploaded photos are sent to Groq.

Analysis can take several seconds. The Admin page's **Refresh** button reloads the confidence score, suggested category and priority, flags, explanation, and photo analysis.

The admin portal shows Groq's suggested responsible institution, but an admin must choose the institution before forwarding. Confidence scores below 50% appear in the report flags for human review. Likely duplicate pairs appear in **Duplicate Dashboard**. Admins can inspect the reports, confirm and link them into a group, or mark them as not duplicates. Confirmed group members are displayed together on each linked report in the institution portal.

## Free limits and privacy

The configured Qwen 3.8 27B model supports text, image input, and JSON schema output. Groq currently lists free-plan limits of 30 requests per minute and 1,000 per day for this model; confirm the active limits in the [Groq Console](https://console.groq.com/docs/rate-limits), since limits and model availability can change. Free use is rate limited and may return errors when limits are reached.

This integration sends report titles, descriptions, categories, locations, prior report candidates, the institution directory, and up to three attached photos (within the request size cap) to Groq for analysis. Review Groq's [data controls](https://console.groq.com/docs/your-data) and terms before enabling analysis for real citizen data.
