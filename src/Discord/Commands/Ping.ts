import { makeSlashCommand } from "discord-hono";
import factory from "../init";

const Ping = factory.command(makeSlashCommand("ping", "Replies with Pong!"), (c) => c.res("Pong!"));

export default Ping;
