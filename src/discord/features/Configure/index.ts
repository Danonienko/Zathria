import Command from "./Command.ts";
import ConfigPanel from "./ConfigPanel.ts";

export default [Command, ...ConfigPanel] as const;
