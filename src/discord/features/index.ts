import Configure from "./configure/index.ts";
import Ping from "./ping.ts";

export default [Ping, ...Configure] as const;
