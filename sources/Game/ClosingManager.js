import { Game } from './Game.js'
import { Inputs } from './Inputs/Inputs.js'
import { Menu } from './Menu.js'
import { Modals } from './Modals.js'
import { CircuitArea } from './World/Areas/CircuitArea.js'
import { LabArea } from './World/Areas/LabArea.js'
import { ProjectsArea } from './World/Areas/ProjectsArea.js'

export class ClosingManager
{
    constructor()
    {
        this.game = Game.getInstance()

        this.game.inputs.addActions([
            // Keyboard Escape covers every category, including racing (pausing
            // the race). Gamepad circle excludes 'racing' - every face button
            // is already used for driving there (cross/interact, circle/boost,
            // square/brake, triangle/suspensions), so sharing it would fire
            // "close" every time you boost mid-race. Racers pause via Start instead.
            { name: 'close', categories: [ 'modal', 'menu', 'racing', 'cinematic', 'wandering' ], keys: [ 'Keyboard.Escape' ] },
            { name: 'closeGamepad', categories: [ 'modal', 'menu', 'cinematic', 'wandering' ], keys: [ 'Gamepad.circle' ] },
            { name: 'pause', categories: [ 'modal', 'menu', 'racing', 'cinematic', 'wandering' ], keys: [ 'Gamepad.start' ] }
        ])

        // Close input => Go through everything that can be closed
        const closeHandler = (action) =>
        {
            if(action.active)
            {
                // Circuit emoji select => Close
                if(this.game.world.areas?.circuit?.menu.inputEmoji.isOpen)
                    this.game.world.areas.circuit.menu.inputEmoji.close()
                
                // Modal open => Close
                else if(this.game.modals.state === Modals.OPEN)
                    this.game.modals.close()
                
                // Menu open => Close
                else if(this.game.menu.state === Menu.OPEN || (this.game.inputs.mode !== Inputs.MODE_GAMEPAD && this.game.menu.state === Menu.OPENING))
                    this.game.menu.close()

                // Circuit running
                else if(this.game.world.areas?.circuit?.state === CircuitArea.STATE_RUNNING || this.game.world.areas?.circuit?.state === CircuitArea.STATE_STARTING)
                    this.game.menu.open('circuit')

                // Projects => Close
                else if(this.game.world.areas?.projects && (this.game.world.areas?.projects.state === ProjectsArea.STATE_OPEN || this.game.world.areas?.projects.state === ProjectsArea.STATE_OPENING))
                    this.game.world.areas.projects.close()

                // Lab => Close
                else if(this.game.world.areas?.lab && (this.game.world.areas?.lab.state === LabArea.STATE_OPEN || this.game.world.areas?.lab.state === LabArea.STATE_OPENING))
                    this.game.world.areas.lab.close()

                // Nothing opened and used the keyboard Escape key => Open default modal
                else if(action.activeKeys.has('Keyboard.Escape'))
                    this.game.menu.open()
            }
        }
        this.game.inputs.events.on('close', closeHandler)
        this.game.inputs.events.on('closeGamepad', closeHandler)

        // Pause input => Close menu or open menu  intro
        this.game.inputs.events.on('pause', (action) =>
        {
            if(action.active)
            {
                if(this.game.menu.state === Menu.OPEN || this.game.menu.state === Menu.OPENING)
                {
                    this.game.menu.close()
                }
                else
                {
                    this.game.menu.open('home')
                }
            }
        })

        // On modal open => Close menu
        this.game.modals.events.on('open', () =>
        {
            if(this.game.menu.state === Menu.OPEN || this.game.menu.state === Menu.OPENING)
                this.game.menu.close()
        })

        // On menu open => Close modal
        this.game.menu.events.on('open', () =>
        {
            if(this.game.modals.state === Modals.OPEN || this.game.modals.state === Modals.OPENING)
                this.game.modals.close()
        })

        // On modal close => Go to wandering or racing
        const modalMenuCloseCallback = () =>
        {
            this.game.inputs.filters.clear()

            if(
                this.game.world.areas?.circuit?.state === CircuitArea.STATE_RUNNING ||
                this.game.world.areas?.circuit?.state === CircuitArea.STATE_STARTING ||
                this.game.world.areas?.circuit?.state === CircuitArea.STATE_ENDING
            )
            {
                this.game.inputs.filters.add('racing')
            }
            else
            {
                this.game.inputs.filters.add('wandering')
            }
        }
        this.game.modals.events.on('close', modalMenuCloseCallback)
        this.game.menu.events.on('close', modalMenuCloseCallback)
    }
}