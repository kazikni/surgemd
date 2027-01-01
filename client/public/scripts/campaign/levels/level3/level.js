return {
    methods:{
        initialize_mode(){
            return {
                mode:"normal",
                settings:{
                    group_size:2,
                    map: {
                        def: "tundra"
                    }
                }
            }
        }
    },
    events:{
        async [level_events.begin](){
            this.characters=[
                await this.load_character({path:"../../characters/mark.jsonc"}),
                await this.load_character({path:"../../characters/maria.jsonc"})
            ]
        },
        async [level_events.before](){
            const cutscene=[]
            if(this.config.start_question){
                cutscene.push(
                    {type:CutsceneCommandType.SetFrame,frame:"/assets/img/menu/loading_screens/tundra.png"},
                    {type:CutsceneCommandType.WaitInput},
                    {type:CutsceneCommandType.SetFrame}
                )
            }
            cutscene.push(...this.make_level_intro())
            await this.show_cutscene(cutscene)

            const idx=await this.character_selection(this.characters)
            this.character=this.characters[idx]
            this.characters.splice(idx,1)
            this.allies=this.characters
        },
        [level_events.start](){
            for(let i=0;i<98;i++){
                const bot=this.app.players.add_bot(new BasicHumanAI({...BasicHumanAI.skill_level[random.int(1,7)],bravery:random.float(0.1,1),aggression:random.float(0.1,1),greed:random.float(0.1,1),teamwork:random.float(0.1,1),curiosity:random.float(0.1,1)}))
                this.app.players.join(bot,{name:"Bot-"+(i+1).toString()})
            }
        },
        [level_events.spawn_player](human){
            if(this.character)this.apply_character(human,this.character)

            for(const a of this.allies){
                const bot=this.app.players.add_bot(new BasicHumanAI({...BasicHumanAI.skill_level[a.ai?.skill_level??1],...a.ai?.params??{}}))
                const h=this.app.players.join(bot,{name:a.name})
                this.apply_character(h,a)
            }
            
        }
    }
}