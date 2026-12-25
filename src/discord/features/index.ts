import Configure from "./Configure/index.ts";
import Ping from "./Ping.ts";

export default [Ping, ...Configure] as const;
