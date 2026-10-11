import { Inngest } from "inngest";

// En local : `npx inngest-cli@latest dev` (INNGEST_DEV=1). En production : INNGEST_SIGNING_KEY.
export const inngest = new Inngest({ id: "fidelipass" });
