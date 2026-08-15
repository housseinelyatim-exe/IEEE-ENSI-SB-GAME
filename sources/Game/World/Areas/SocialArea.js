import * as THREE from 'three/webgpu'
import { color } from 'three/tsl'
import { Game } from '../../Game.js'
import { InteractivePoints } from '../../InteractivePoints.js'
import socialData from '../../../data/social.js'
import { InstancedGroup } from '../../InstancedGroup.js'
import { Area } from './Area.js'
import { View } from '../../View.js'
import { MeshDefaultMaterial } from '../../Materials/MeshDefaultMaterial.js'

export class SocialArea extends Area
{
    constructor(model)
    {
        super(model)

        this.center = this.references.items.get('center')[0].position

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '👨‍🦲 Social',
                expanded: false,
            })
        }

        this.setLinks()
        this.setFans()
        this.setStatue()
        this.removeCharacters()

        const findOwnObjectByName = (name) => this.objects.items.find(
            (object) => object.visual?.object3D?.name === name
        )

        this.replaceIconPlaque(findOwnObjectByName('discord'), 'socialMapIcon', 'social/map.glb')
        this.replaceIconPlaque(findOwnObjectByName('twitch'), 'socialInstagramIcon', 'social/instagram.glb')
        this.replaceIconPlaque(findOwnObjectByName('youtube'), 'socialFacebookIcon', 'social/facebook.glb')
        this.replaceIconPlaque(findOwnObjectByName('x'), 'socialWebsiteIcon', 'social/website.glb')
        this.replaceIconPlaque(findOwnObjectByName('bluesky001'), 'socialPhoneIcon', 'social/phone.glb')
        this.replaceIconPlaque(findOwnObjectByName('onlyfans'), 'socialIeeeIcon', 'social/ieee.glb')
        this.replaceIconPlaque(this.references.items.get('statue')[0].userData.object, 'socialEnsiIcon', 'social/ensi-statue.glb', -1.3)
        this.setIeeeLink()
        // this.setFWA()
        this.setAchievement()
    }

    /**
     * Standalone trigger for the ieee.org link, placed right at the ieee
     * icon plaque (the "onlyFans" reference position, reused rather than
     * added to socialData - adding a 9th entry there reshuffles the radial
     * spacing of all 8 existing points since it's based on total count).
     */
    setIeeeLink()
    {
        this.game.interactivePoints.create(
            this.references.items.get('onlyFans')[0].position,
            'IEEE',
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                window.open('https://www.ieee.org', '_blank')
            },
            () =>
            {
                this.game.inputs.interactiveButtons.addItems(['interact'])
            },
            () =>
            {
                this.game.inputs.interactiveButtons.removeItems(['interact'])
            },
            () =>
            {
                this.game.inputs.interactiveButtons.removeItems(['interact'])
            }
        )
    }

    /**
     * baguira/sudo/boy (winged statue + boy figure standing near the main
     * statue) - remove permanently, including from the reset-revival path
     * (see LandingArea's letters for the same pattern).
     */
    removeCharacters()
    {
        for(const name of [ 'baguira', 'sudo', 'boy' ])
        {
            const object = this.objects.items.find(
                (o) => o.visual?.object3D?.name === name
            )

            if(!object)
                continue

            this.game.objects.disable(object)
            if(object.visual)
                object.visual.parent = null
        }
    }

    /**
     * Swap one of the existing icon plaques (added directly in Blender,
     * e.g. "discordPhysicalDynamic" -> "discord" after the physics pipeline
     * strips "Physical"/"Dynamic" from the name) for a new model, matching
     * the flat stone-gray color the other plaques use.
     */
    async replaceIconPlaque(oldObject, resourceKey, path, yOffset = 0)
    {
        // Capture position, rotation AND size while it's still attached to
        // its parent - doing this after detaching loses the "social" group's
        // own scale factor and gives a wrong (too large) reference size.
        if(!oldObject)
            return

        const position = new THREE.Vector3()
        oldObject.visual.object3D.getWorldPosition(position)
        position.y += yOffset
        const targetSize = new THREE.Box3().setFromObject(oldObject.visual.object3D).getSize(new THREE.Vector3())

        // Every correctly-standing plaque (discord/twitch/youtube/x/mail)
        // uses identity rotation - some source objects (bluesky, onlyfans)
        // were themselves already tilted in the scene, so match the
        // standing convention instead of copying their rotation verbatim
        const quaternion = new THREE.Quaternion()

        this.game.objects.disable(oldObject)
        if(oldObject.visual)
            oldObject.visual.parent = null

        const resources = await this.game.resourcesLoader.load([
            [ resourceKey, path, 'gltf' ],
        ])

        const icon = resources[resourceKey].scene

        // The shared "palette" material is a texture atlas - a new mesh's
        // own UVs don't point at the other icons' region, so reusing it just
        // samples a random part of the atlas. The other icon plaques
        // (linkedIn/twitch/youtube) all sample UV (0.421, 0.5), which is
        // this exact solid-color swatch in static/palette.png - use it flat.
        const material = new MeshDefaultMaterial({
            colorNode: color('#a49876'),
            hasWater: false,
            hasLightBounce: false
        })
        icon.traverse((child) =>
        {
            if(child.isMesh)
                child.material = material
        })

        // Scale to match the plaque it's replacing, then shrink further
        let box = new THREE.Box3().setFromObject(icon)
        let size = box.getSize(new THREE.Vector3())
        const scale = (targetSize.x / size.x) * 0.75
        icon.scale.setScalar(scale)

        box = new THREE.Box3().setFromObject(icon)
        size = box.getSize(new THREE.Vector3())
        const originToCenter = box.getCenter(new THREE.Vector3()).sub(icon.position)

        this.game.objects.add(
            {
                model: icon,
                updateMaterials: false
            },
            {
                type: 'dynamic',
                position: position.clone().sub(originToCenter),
                rotation: quaternion,
                mass: 1,
                sleeping: true,
                colliders:
                [
                    {
                        shape: 'cuboid',
                        parameters: [ size.x * 0.5, size.y * 0.5, size.z * 0.5 ],
                        // The body's origin is offset from the mesh's own
                        // geometric center (see position above) so the visual
                        // renders in the right spot - the collider needs the
                        // same offset, otherwise it floats away from what's
                        // actually visible and never registers a hit
                        position: { x: originToCenter.x, y: originToCenter.y, z: originToCenter.z }
                    }
                ]
            }
        )
    }

    setLinks()
    {
        const radius = 6
        let i = 0

        for(const link of socialData)
        {
            const angle = i * Math.PI / (socialData.length - 1)
            const position = this.center.clone()
            position.x += Math.cos(angle) * radius
            position.y = 1
            position.z -= Math.sin(angle) * radius

            this.interactivePoint = this.game.interactivePoints.create(
                position,
                link.name,
                link.align === 'left' ? InteractivePoints.ALIGN_LEFT : InteractivePoints.ALIGN_RIGHT,
                InteractivePoints.STATE_CONCEALED,
                () =>
                {
                    if(link.url)
                        window.open(link.url, '_blank')
                    else(link.modal)
                        this.game.modals.open(link.modal)
                },
                () =>
                {
                    this.game.inputs.interactiveButtons.addItems(['interact'])
                },
                () =>
                {
                    this.game.inputs.interactiveButtons.removeItems(['interact'])
                },
                () =>
                {
                    this.game.inputs.interactiveButtons.removeItems(['interact'])
                }
            )
            
            i++
        }
    }

    setFans()
    {
        const baseFan = this.references.items.get('fan')[0]
        baseFan.castShadow = true
        baseFan.receiveShadow = true

        baseFan.position.set(0, 0, 0)

        // Update materials 
        this.game.materials.updateObject(baseFan)

        baseFan.removeFromParent()
        
        this.fans = {}
        this.fans.spawnerPosition = this.references.items.get('onlyFans')[0].position
        this.fans.count = 30
        this.fans.visibleCount = 0
        this.fans.currentIndex = 0
        this.fans.mass = 0.02
        this.fans.objects = []

        const references = []

        for(let i = 0; i < this.fans.count; i++)
        {
            // Reference
            const reference = new THREE.Object3D()

            reference.position.copy(this.fans.spawnerPosition)
            reference.position.y += 99
            reference.needsUpdate = true
            references.push(reference)
            
            // Object
            const object = this.game.objects.add(
                {
                    model: reference,
                    updateMaterials: false,
                    castShadow: false,
                    receiveShadow: false,
                    parent: null,
                },
                {
                    type: 'dynamic',
                    position: reference.position,
                    rotation: reference.quaternion,
                    friction: 0.7,
                    mass: this.fans.mass,
                    sleeping: true,
                    enabled: false,
                    colliders: [ { shape: 'cuboid', parameters: [ 0.45, 0.65, 0.45 ], category: 'object' } ],
                    waterGravityMultiplier: - 1
                },
            )

            this.fans.objects.push(object)
        }

        this.fans.instancedGroup = new InstancedGroup(references, baseFan)

        this.fans.pop = () =>
        {
            const object = this.fans.objects[this.fans.currentIndex]

            const spawnPosition = this.fans.spawnerPosition.clone()
            spawnPosition.x += (Math.random() - 0.5) * 4
            spawnPosition.y += 4 * Math.random()
            spawnPosition.z += (Math.random() - 0.5) * 4
            object.physical.body.setTranslation(spawnPosition)
            object.physical.body.setEnabled(true)
            object.physical.body.setLinvel({ x: 0, y: 0, z: 0 })
            object.physical.body.setAngvel({ x: 0, y: 0, z: 0 })
            object.physical.body.wakeUp()
            // this.game.ticker.wait(1, () =>
            // {
            //     object.physical.body.applyImpulse({
            //         x: (Math.random() - 0.5) * this.fans.mass * 2,
            //         y: Math.random() * this.fans.mass * 3,
            //         z: this.fans.mass * 7
            //     }, true)
            //     object.physical.body.applyTorqueImpulse({ x: 0, y: 0, z: 0 }, true)
            // })

            this.fans.currentIndex = (this.fans.currentIndex + 1) % this.fans.count

            this.fans.visibleCount = Math.min(this.fans.visibleCount + 1, this.fans.count)

            // Sound
            this.game.audio.groups.get('click').play(true)

            // Achievement
            this.game.achievements.setProgress('fan', 1)
        }
    }

    setStatue()
    {
        this.statue = {}
        this.statue.body = this.references.items.get('statue')[0].userData.object.physical.body
        this.statue.down = false
    }

    setFWA()
    {
        this.fwa = {}

        // Confetti
        let i = 0
        this.fwa.positions = [
            new THREE.Vector3(23.5, 0, -18.5),
            new THREE.Vector3(27, 0, -19.5),
        ]
        const pop = () =>
        {
            i++
            const position = this.fwa.positions[i % this.fwa.positions.length]
            this.game.world.confetti.pop(position)
            
            setTimeout(pop, 500 + Math.random() * 1500)
        }
        setTimeout(pop, 2000)
        
        // Interactive points
        game.interactivePoints.temporaryHide()

        // Input => start
        this.game.inputs.addActions([
            { name: 'startFWA', categories: [ 'intro', 'modal', 'menu', 'racing', 'cinematic', 'wandering' ], keys: [ 'Keyboard.k' ] },
            { name: 'winFWA', categories: [ 'intro', 'modal', 'menu', 'racing', 'cinematic', 'wandering' ], keys: [ 'Keyboard.j' ] },
        ])
        this.game.inputs.events.on('startFWA', (action) =>
        {
            if(action.active)
            {
                // View
                game.view.zoom.baseRatio = 0.55
                game.view.zoom.ratio = 0.55
                game.view.zoom.smoothedRatio = 0.55
                game.view.focusPoint.position.set(25, 0, -19.2)
                game.view.focusPoint.isTracking = false
                window.setTimeout(() =>
                {
                    this.game.view.setMode(View.MODE_FREE)
                }, 1000)

                // Weather
                this.game.weather.override.start(
                    {
                        humidity: 0,
                        electricField: 0,
                        clouds: 0,
                        wind: 0
                    },
                    0
                )
        
                // Day cycles
                this.game.dayCycles.override.start(
                    {
                        progress: 0.87
                    },
                    0
                )
                
                // Buttons
                document.querySelector('.js-menu-trigger').style.display = 'none'
                document.querySelector('.js-map-trigger').style.display = 'none'
            }
        })
        this.game.inputs.events.on('winFWA', (action) =>
        {
            if(action.active)
            {
                this.game.achievements.setProgress('foty', 1)
            }
        })
    }

    setAchievement()
    {
        this.events.on('boundingIn', () =>
        {
            this.game.achievements.setProgress('areas', 'social')
        })
    }

    update()
    {
        if(this.fans.visibleCount)
        {
            let allFansSleeping = true
            for(const fan of this.fans.objects)
                allFansSleeping = allFansSleeping && fan.physical.body.isSleeping()

            if(!allFansSleeping)
                this.fans.instancedGroup.updateBoundings()
        }
    
        if(this.statue && !this.statue.down && !this.statue.body.isSleeping())
        {
            const statueUp = new THREE.Vector3(0, 1, 0)
            statueUp.applyQuaternion(this.statue.body.rotation())
            if(statueUp.y < 0.25)
            {
                this.statue.down = true
                this.game.achievements.setProgress('statueDown', 1)
            }
        }

        for(const object of this.fans.objects)
        {
            if(!object.physical.body.isSleeping() && object.physical.body.isEnabled())
                object.visual.object3D.needsUpdate = true
        }
    }
}
