import { Bot, type Transformer, type Update } from "../src/deps.deno.ts";
import { Menu } from "../src/menu.ts";

function assertEquals(actual: unknown, expected: unknown) {
    if (actual !== expected) {
        throw new Error(`Expected ${expected}, got ${actual}`);
    }
}

interface ReplyMarkupPayload {
    reply_markup?: {
        inline_keyboard?: { callback_data?: string }[][];
    };
}

function makeBot(onClick: () => void) {
    const bot = new Bot("dummy", {
        botInfo: {
            id: 1,
            is_bot: true,
            first_name: "bot",
            username: "bot",
            can_join_groups: true,
            can_read_all_group_messages: false,
            supports_inline_queries: false,
            can_connect_to_business: false,
            has_main_web_app: false,
            has_topics_enabled: false,
            allows_users_to_create_topics: false,
            can_manage_bots: false,
            supports_join_request_queries: false,
            supports_guest_queries: false,
            needs_inline_query_location: false,
            has_topic_sidebar: false,
        },
    });
    const menu = new Menu("root").text("A", () => onClick());
    bot.use(menu);
    const apiCalls: string[] = [];
    let callbackData = "";
    bot.api.config.use((_prev, method, payload) => {
        apiCalls.push(method);
        const keyboard = (payload as ReplyMarkupPayload).reply_markup
            ?.inline_keyboard;
        if (keyboard) callbackData = keyboard[0][0].callback_data ?? "";
        const response = { ok: true as const, result: true };
        return Promise.resolve(
            response as unknown as Awaited<ReturnType<Transformer>>,
        );
    });
    bot.command("start", (ctx) => ctx.reply("menu", { reply_markup: menu }));
    return { bot, menu, apiCalls, callbackData: () => callbackData };
}

function callbackUpdate(data: string): Update {
    return {
        update_id: 1,
        callback_query: {
            id: "1",
            from: { id: 2, is_bot: false, first_name: "user" },
            chat_instance: "x",
            data,
            message: {
                message_id: 3,
                date: 0,
                chat: { id: 4, type: "private", first_name: "user" },
            },
        },
    };
}

Deno.test("ignores callback data with a malformed button position", async () => {
    let clicks = 0;
    const { bot, apiCalls } = makeBot(() => clicks++);
    await bot.handleUpdate(callbackUpdate("root/zz/zz//h1234"));
    await bot.handleUpdate(callbackUpdate("root/0/1g//h1234"));
    assertEquals(clicks, 0);
    assertEquals(apiCalls.length, 0);
});

Deno.test("still handles a rendered button", async () => {
    let clicks = 0;
    const { bot, callbackData } = makeBot(() => clicks++);
    const startUpdate: Update = {
        update_id: 1,
        message: {
            message_id: 1,
            date: 0,
            text: "/start",
            entities: [{ type: "bot_command", offset: 0, length: 6 }],
            from: { id: 2, is_bot: false, first_name: "user" },
            chat: { id: 4, type: "private", first_name: "user" },
        },
    };
    await bot.handleUpdate(startUpdate);
    const data = callbackData();
    if (!data) throw new Error("Menu was not rendered");
    await bot.handleUpdate(callbackUpdate(data));
    assertEquals(clicks, 1);
});
