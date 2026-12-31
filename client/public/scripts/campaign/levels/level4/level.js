return {
    events:{
        async [level_events.begin](){
            this.character=await this.load_character({
                path:"../../characters/vinii.jsonc",
                boosts:[
                    {def:"green_bless",value:1,weight:1}
                ],
                inventory:{
                    hand:1,
                    give:[
                        {item:"tactical_pack"},
                        {item:"elite_vest",no_droppable:true},
                        {item:"lastman_helmet",no_droppable:true},
                        [
                            {item:"bonesaw",weight:1},
                            {item:"pan",weight:1}
                        ],
                        [
                            {item:"spas12",ammo:true,weight:1},
                            {item:"m870",ammo:true,weight:1},
                            {item:"awm",ammo:true,weight:0.5},
                            {item:"awp",ammo:true,weight:0.5}
                        ],
                        [
                            {item:"pkp",ammo:true,weight:30},
                            {item:"m249",ammo:true,weight:27},
                            {item:"xm556",ammo:true,weight:25}
                        ],
                        [
                            {item:"rip_ammo",slot:"accessorys",weight:1},
                            {item:"hp_bullets",slot:"accessorys",weight:1}
                        ],
                        {item:"bandage",count:15},
                        {item:"medikit",count:4},
                        {item:"frag_grenade",count:12},
                        {item:"mirv_grenade",count:10},
                        {item:"molotov",count:5},
                        {item:"yellow_flare",count:6},
                        {item:"red_flare",count:1},
                        {item:"p76",count:80},
                        {item:"c45",count:320},
                        {item:"c51",count:320},
                        {item:"l19",count:400},
                        {item:"l15",count:400},
                        {item:"c22",count:320},
                        {item:"p85",count:40},
                        {item:"scope_2"},
                        {item:"scope_3"},
                        {item:"scope_4"}
                    ]
                }
            })
        },
        [level_events.start](){
            this.mode.deadzone.jump_stages(5)
            for(const p of this.scene.players.living()){
                const position=this.mode.get_spawn_position(p.human)
                if(position)p.human.position=position
            }
            /*
        this.game.modeManager.add_enemies([
             {
                "def": {
                    "ai": {
                        "kind": "dumb"
                    },
                    "boosts": [
                        {"weight": 7,"def": "adrenaline","value": 0},
                        {"weight": 1,"def": "adrenaline","value": 1},
                        {"weight": 1,"def": "shield","value": 1}
                    ],
                    "inventory": {
                        "infinity_ammo": true,
                        "hand": 1,
                        "backpack": [
                            {
                                "item": "",
                                "weight": 28
                            },
                            {
                                "item": "basic_pack",
                                "weight": 20
                            },
                            {
                                "item": "military_pack",
                                "weight": 15,
                                "drop_chance": 0.3
                            },
                            {
                                "item": "tactical_pack",
                                "weight": 10,
                                "drop_chance": 0.5
                            }
                        ],
                        "vest": [
                            {
                                "item": "",
                                "weight": 28
                            },
                            {
                                "item": "civil_vest",
                                "weight": 20,
                                "drop_chance": 0.3
                            },
                            {
                                "item": "military_vest",
                                "weight": 15,
                                "drop_chance": 0.5
                            },
                            {
                                "item": "tactical_vest",
                                "weight": 10,
                                "drop_chance": 0.75
                            }
                        ],
                        "helmet": [
                            {
                                "item": "",
                                "weight": 28
                            },
                            {
                                "item": "bike_helmet",
                                "weight": 20,
                                "drop_chance": 0.5
                            },
                            {
                                "item": "military_helmet",
                                "weight": 15,
                                "drop_chance": 0.3
                            },
                            {
                                "item": "tactical_helmet",
                                "weight": 10,
                                "drop_chance": 0.75
                            }
                        ],
                        "melee": [
                            {
                                "item": "fist",
                                "weight": 30
                            },
                            {
                                "item": "survival_knife",
                                "weight": 15
                            },
                            {
                                "item": "shovel",
                                "weight": 10
                            },
                            {
                                "item": "axe",
                                "weight": 5
                            },
                            {
                                "item": "crowbar",
                                "weight": 4
                            },
                            {
                                "item": "katana",
                                "weight": 1
                            },
                            {
                                "item": "sledgehammer",
                                "weight": 0.75
                            },
                            {
                                "item": "pan",
                                "weight": 0.75
                            }
                        ],
                        "gun1": [
                            {
                                "item": "m9",
                                "weight": 20
                            },
                            {
                                "item": "m9_dual",
                                "weight": 15
                            },
                            {
                                "item": "taurustx",
                                "weight": 20
                            },
                            {
                                "item": "taurustx_dual",
                                "weight": 15
                            },
                            {
                                "item": "ak47",
                                "weight": 10
                            },
                            {
                                "item": "hp18",
                                "weight": 8
                            },
                            {
                                "item": "m870",
                                "weight": 5
                            },
                            {
                                "item": "spas12",
                                "weight": 1
                            },
                            {
                                "item": "kar98k",
                                "weight": 1
                            },
                            {
                                "item": "awp",
                                "weight": 0.5
                            },
                            {
                                "item": "m2_2",
                                "weight": 0.5
                            },
                            {
                                "item": "pkp",
                                "weight": 0.1
                            },
                            {
                                "item": "awm",
                                "weight": 0.1
                            }
                        ],
                        "aitems": {
                            "p76": 15,
                            "c45": 100,
                            "c51": 100,
                            "c22": 100,
                            "l19": 100,
                            "l15": 100
                        }
                    },
                    "team":1
                },
                "count": 10
            },
            {
                "def": {
                    "ai": {
                        "kind": "advanced_legacy"
                    },
                    "boosts": [
                        {"weight": 1,"def": "adrenaline","value": 0},
                        {"weight": 1,"def": "adrenaline","value": 1},
                        {"weight": 1,"def": "shield","value": 1}
                    ],
                    "inventory": {
                        "infinity_ammo": true,
                        "hand": 1,
                        "backpack": [
                            {"item": "basic_pack","weight": 15},
                            {"item": "military_pack","weight": 10},
                            {"item": "tactical_pack","weight": 5}
                        ],
                        "vest": [
                            {"item": "civil_vest","weight": 15},
                            {"item": "military_vest","weight": 10},
                            {"item": "tactical_vest","weight": 5}
                        ],
                        "helmet": [
                            {"item": "bike_helmet","weight": 15},
                            {"item": "military_helmet","weight": 10},
                            {"item": "tactical_helmet","weight": 5}
                        ],
                        "melee": [
                            {
                                "item": "fist",
                                "weight": 11
                            },
                            {
                                "item": "survival_knife",
                                "weight": 10
                            },
                            {
                                "item": "shovel",
                                "weight": 10
                            },
                            {
                                "item": "axe",
                                "weight": 5
                            },
                            {
                                "item": "crowbar",
                                "weight": 5
                            },
                            {
                                "item": "katana",
                                "weight": 1
                            },
                            {
                                "item": "sledgehammer",
                                "weight": 0.75
                            },
                            {
                                "item": "pan",
                                "weight": 0.75
                            },
                            {
                                "item": "bonesaw",
                                "weight": 0.25
                            }
                        ],
                        "gun1": [
                            {"item": "m870","weight": 5},
                            {"item": "hp18","weight": 5},
                            {"item": "super_conqueror","weight": 3},
                            {"item": "blr81","weight": 3},
                            {"item": "spas12","weight": 1.5},
                            {"item": "kar98k","weight": 1.5},
                            {"item": "awp","weight": 0.5},
                            {"item": "awm","weight": 0.1}
                        ],
                        "gun2": [
                            {"item": "m9_dual", "weight": 10},
                            {"item": "taurustx_dual","weight": 10},
                            {"item": "mp5","weight": 7},
                            {"item": "ak47","weight": 7},
                            {"item": "ar15","weight": 7},
                            {"item": "colt1873_dual","weight": 6},
                            {"item": "desert_eagle","weight": 6},
                            {"item": "m1921","weight": 5},
                            {"item": "famas","weight": 5},
                            {"item": "kar98k","weight": 1},
                            {"item": "awp","weight": 0.5},
                            {"item": "desert_eagle_dual","weight": 0.5},
                            {"item": "pkp","weight": 0.1}
                        ],
                        "aitems": {
                            "p76": 30,
                            "c45": 160,
                            "c51": 160,
                            "c22": 160,
                            "l19": 200,
                            "l15": 200
                        }
                    },
                    "loadout":{
                        "wrapping":["aqua","shiny","aqua_blue","gradient"]
                    },
                    "team":1
                },
                "count": 14
            },
            {
                "def": {
                    "name": "Gigi",
                    "group_color": 5205751,
                    "loadout": {
                        "hair": "hair_2",
                        "hair_tint": 1122066,
                        "body": "body_1",
                        "body_tint": 15771967,
                        "eyes": "eyes_2",
                        "shirt": "red_shirt",
                        "legs": "blue_jeans_pants",
                        "accessorys": ["white_hair_bow"],
                        "wrapping":"aqua_blue"
                    },
                    "ai": {
                        "kind": "advanced_legacy"
                    },
                    "boosts": [
                        {"weight": 1,"def": "adrenaline","value": 1},
                        {"weight": 1,"def": "shield","value": 1}
                    ],
                    "inventory": {
                        "infinity_ammo": true,
                        "hand": 1,
                        "backpack": [{"item": "tactical_pack","weight": 1}],
                        "vest": [{"item": "tactical_vest","weight": 1}],
                        "helmet": [{"item": "medic_helmet","weight": 1}],
                        "melee": [{"item": "bonesaw","weight": 3},{"item": "pan","weight": 1}],
                        "gun1": [
                            {"item": "m870","weight": 5},
                            {"item": "spas12","weight": 1.5},
                            {"item": "kar98k","weight": 1.5},
                            {"item": "awp","weight": 0.5},
                            {"item": "awm","weight": 0.1}
                        ],
                        "gun2": [
                            {"item": "kar98k","weight": 1},
                            {"item": "awp","weight": 0.5},
                            {"item": "awm","weight": 0.1}
                        ],
                        "aitems": {
                            "p76": 80,
                            "c45": 320,
                            "c51": 320,
                            "c22": 320,
                            "l19": 400,
                            "l15": 400
                        }
                    },
                    "team":1
                },
                "count": 1
            }
        ])
            */
        },
        async [level_events.spawn_player](player,human,first){
            if(this.character)this.apply_character(human,this.character)
            if(!first)return
            this.scene.players.add_status(player,"kills",6)
            this.scene.players.add_status(player,"damage",865)
            this.scene.players.add_status(player,"damage_taken",453)

            const cutscene=[]
            if(this.config.start_question){
                cutscene.push(
                    {type:CutsceneCommandType.SetFrame,frame:"/assets/img/menu/loading_screens/paper.png"},
                    {type:CutsceneCommandType.WaitInput},
                    {type:CutsceneCommandType.SetFrame}
                )
            }
            cutscene.push(...this.make_level_intro())
            await this.show_cutscene(cutscene)
        }
    }
}
