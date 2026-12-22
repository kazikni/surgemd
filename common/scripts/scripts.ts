import * as core from "common/engine/core.ts";

import * as c_background_effect from "./config/background_effect.ts"
import * as c_book from "./config/book.ts"
import * as c_config from "./config/config.ts"

import * as d_tables from "./definitions/loot_tables.ts"

import * as o_constants from "./others/constants.ts"
import * as o_functions from "./others/functions.ts"
import * as o_item from "./others/item.ts"
import * as o_terrain from "./others/terrain.ts"

export const globals:Record<string,any>={
    ...core,

    ...c_background_effect,
    ...c_book,
    ...c_config,

    ...d_tables,

    ...o_constants,
    ...o_functions,
    ...o_item,
    ...o_terrain,
}