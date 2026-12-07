# Backstoria

Everyone has a backstory. Map where you've lived, studied and worked, share one link, and compare lives side by side.

Live: https://backstoria.danisbuilding.cc

- Vite + React, deployed on Cloudflare Pages (build `npm run build`, output `dist`)
- Supabase (free org "danisbuilding free", project `backstoria`, schema in `supabase-schema.sql`): email one-time-code login, `timelines`, `saves`, `events`
- Works without an account (localStorage); saving moves timelines into the account
