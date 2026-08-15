import * as THREE from 'three/webgpu'
import { color, float, Fn, instancedArray, mix, normalWorld, positionGeometry, step, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { Inputs } from '../../Inputs/Inputs.js'
import { InteractivePoints } from '../../InteractivePoints.js'
import { Area } from './Area.js'
import gsap from 'gsap'
import { MeshDefaultMaterial } from '../../Materials/MeshDefaultMaterial.js'

export class LandingArea extends Area
{
    constructor(model)
    {
        super(model)

        this.localTime = uniform(0)

        this.setLetters()
        this.setKiosk()
        this.setControls()
        this.setBonfire()
        this.setAchievement()
    }

    setLetters()
    {
        const references = this.references.items.get('letters')

        // Measure the footprint of the original "Bruno Simon" letters before removing them
        const box = new THREE.Box3()
        const worldPosition = new THREE.Vector3()
        for(const reference of references)
        {
            reference.getWorldPosition(worldPosition)
            box.expandByPoint(worldPosition)
        }
        const center = box.getCenter(new THREE.Vector3())
        const size = box.getSize(new THREE.Vector3())

        // Hide and disable physics for the original physical letters, permanently
        // (clear the stored parent too, otherwise Objects.resetObject() re-adds
        // the visual back to the scene whenever the player hits "reset")
        for(const reference of references)
        {
            const object = reference.userData.object
            this.game.objects.disable(object)
            if(object.visual)
                object.visual.parent = null
        }

        this.setLogo(center, size.x)
    }

    async setLogo(center, targetWidth)
    {
        const resources = await this.game.resourcesLoader.load([
            [ 'landingLogo', 'logo/logo.glb', 'gltf' ],
        ])

        const logo = resources.landingLogo.scene

        // Recolor to white
        const material = new MeshDefaultMaterial({
            colorNode: color('#ffffff'),
            hasWater: false,
            hasLightBounce: false
        })
        logo.traverse((child) =>
        {
            if(child.isMesh)
                child.material = material
        })

        // Source model is authored flat (image plane on XZ) - stand it upright,
        // with a slight counter-clockwise tilt around Z
        const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.5, 0, Math.PI / 16))
        logo.quaternion.copy(rotation)

        // Scale uniformly to roughly match the footprint the letters used to occupy
        let box = new THREE.Box3().setFromObject(logo)
        let size = box.getSize(new THREE.Vector3())
        const scale = (targetWidth / size.x) * 0.5
        logo.scale.setScalar(scale)

        // Re-measure after scaling to get the half-extents for the collider and ground offset
        box = new THREE.Box3().setFromObject(logo)
        size = box.getSize(new THREE.Vector3())
        const originToCenter = box.getCenter(new THREE.Vector3()).sub(logo.position)

        const position = new THREE.Vector3(
            center.x - originToCenter.x,
            size.y * 0.5 - originToCenter.y,
            center.z - originToCenter.z
        )

        // World transform: raw local space (as authored) -> resting pose in the game world
        const worldMatrix = new THREE.Matrix4().compose(position, rotation, new THREE.Vector3(scale, scale, scale))

        // Split every mesh into its disconnected pieces (the diamond shape, each letter, etc.)
        // so they can each get their own physics body and fly apart independently on impact.
        // The source model is a voxel-style extrusion with thousands of tiny disconnected
        // fragments, so raw components are clustered down to a manageable piece count first.
        const meshes = []
        logo.traverse((child) =>
        {
            if(child.isMesh)
            {
                child.updateMatrix()
                meshes.push(child)
            }
        })

        const rawComponents = []
        for(const mesh of meshes)
        {
            for(const component of getConnectedComponents(mesh.geometry, mesh.matrix))
                rawComponents.push({ mesh, ...component })
        }

        const clusters = clusterComponents(rawComponents, 28)

        const pieces = []
        let totalVolume = 0
        for(const cluster of clusters)
        {
            const piece = buildPieceGeometry(cluster)
            totalVolume += piece.volume
            pieces.push(piece)
        }

        const totalMass = 15
        for(const piece of pieces)
        {
            const pieceWorldCenter = piece.localCenter.clone().applyMatrix4(worldMatrix)
            const mass = Math.max(totalMass * piece.volume / totalVolume, 0.1)

            const pieceMesh = new THREE.Mesh(piece.geometry, material)
            pieceMesh.position.copy(pieceWorldCenter)
            pieceMesh.quaternion.copy(rotation)
            pieceMesh.scale.setScalar(scale)
            pieceMesh.castShadow = true
            pieceMesh.receiveShadow = true

            // Register as a dynamic physical object so it flies off independently, like the original letters
            this.game.objects.add(
                {
                    model: pieceMesh,
                    updateMaterials: false
                },
                {
                    type: 'dynamic',
                    position: pieceWorldCenter,
                    rotation,
                    mass,
                    sleeping: true,
                    colliders:
                    [
                        {
                            shape: 'cuboid',
                            parameters: [ piece.size.x * scale * 0.5, piece.size.y * scale * 0.5, piece.size.z * scale * 0.5 ],
                            position: { x: 0, y: 0, z: 0 }
                        }
                    ]
                }
            )
        }
    }

    setKiosk()
    {
        // Interactive point
        const interactivePoint = this.game.interactivePoints.create(
            this.references.items.get('kioskInteractivePoint')[0].position,
            'Map',
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                this.game.inputs.interactiveButtons.clearItems()
                this.game.modals.open('map')
                // interactivePoint.hide()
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

        // this.game.map.items.get('map').events.on('close', () =>
        // {
        //     interactivePoint.show()
        // })
    }

    setControls()
    {
        // Interactive point
        const interactivePoint = this.game.interactivePoints.create(
            this.references.items.get('controlsInteractivePoint')[0].position,
            'Controls',
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                this.game.inputs.interactiveButtons.clearItems()
                this.game.menu.open('controls')
                interactivePoint.hide()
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

        // Menu instance
        const menuInstance = this.game.menu.items.get('controls')

        menuInstance.events.on('close', () =>
        {
            interactivePoint.show()
        })

        menuInstance.events.on('open', () =>
        {
            if(this.game.inputs.mode === Inputs.MODE_GAMEPAD)
                menuInstance.tabs.goTo('gamepad')
            else if(this.game.inputs.mode === Inputs.MODE_MOUSEKEYBOARD)
                menuInstance.tabs.goTo('mouse-keyboard')
            else if(this.game.inputs.mode === Inputs.MODE_TOUCH)
                menuInstance.tabs.goTo('touch')
        })
    }

    setBonfire()
    {
        const position = this.references.items.get('bonfireHashes')[0].position

        // Particles
        let particles = null
        {
            const emissiveMaterial = this.game.materials.getFromName('emissiveOrangeRadialGradient')
    
            const count = 30
            const elevation = uniform(5)
            const positions = new Float32Array(count * 3)
            const scales = new Float32Array(count)
    
    
            for(let i = 0; i < count; i++)
            {
                const i3 = i * 3
    
                const angle = Math.PI * 2 * Math.random()
                const radius = Math.pow(Math.random(), 1.5) * 1
                positions[i3 + 0] = Math.cos(angle) * radius
                positions[i3 + 1] = Math.random()
                positions[i3 + 2] = Math.sin(angle) * radius
    
                scales[i] = 0.02 + Math.random() * 0.06
            }
            
            const positionAttribute = instancedArray(positions, 'vec3').toAttribute()
            const scaleAttribute = instancedArray(scales, 'float').toAttribute()
    
            const material = new THREE.SpriteNodeMaterial()
            material.outputNode = emissiveMaterial.outputNode
    
            const progress = float(0).toVar()
    
            material.positionNode = Fn(() =>
            {
                const newPosition = positionAttribute.toVar()
                progress.assign(newPosition.y.add(this.localTime.mul(newPosition.y)).fract())
    
                newPosition.y.assign(progress.mul(elevation))
                newPosition.xz.addAssign(this.game.wind.direction.mul(progress))
    
                const progressHide = step(0.8, progress).mul(100)
                newPosition.y.addAssign(progressHide)
                
                return newPosition
            })()
            material.scaleNode = Fn(() =>
            {
                const progressScale = progress.remapClamp(0.5, 1, 1, 0)
                return scaleAttribute.mul(progressScale)
            })()
    
            const geometry = new THREE.CircleGeometry(0.5, 8)
    
            particles = new THREE.Mesh(geometry, material)
            particles.visible = false
            particles.position.copy(position)
            particles.count = count
            this.game.scene.add(particles)
        }

        // Hashes
        {
            const alphaNode = Fn(() =>
            {
                const baseUv = uv(1)
                const distanceToCenter = baseUv.sub(0.5).length()
    
                const voronoi = texture(
                    this.game.noises.voronoi,
                    baseUv
                ).g
    
                voronoi.subAssign(distanceToCenter.remap(0, 0.5, 0.3, 0))
    
                return voronoi
            })()
    
            const material = new MeshDefaultMaterial({
                colorNode: color(0x6F6A87),
                alphaNode: alphaNode,
                hasWater: false,
                hasLightBounce: false
            })
    
            const mesh = this.references.items.get('bonfireHashes')[0]
            mesh.material = material
        }

        // Burn
        const burn = this.references.items.get('bonfireBurn')[0]
        burn.visible = false

        // Interactive point
        this.game.interactivePoints.create(
            this.references.items.get('bonfireInteractivePoint')[0].position,
            'Res(e)t',
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                this.game.reset()

                gsap.delayedCall(2, () =>
                {
                    // Bonfire
                    particles.visible = true
                    burn.visible = true
                    this.game.ticker.wait(2, () =>
                    {
                        particles.geometry.boundingSphere.center.y = 2
                        particles.geometry.boundingSphere.radius = 2
                    })

                    // Sound
                    this.game.audio.groups.get('campfire').items[0].positions.push(position)
                })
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

    setAchievement()
    {
        this.events.on('boundingIn', () =>
        {
            this.game.achievements.setProgress('areas', 'landing')
        })
        this.events.on('boundingOut', () =>
        {
            this.game.achievements.setProgress('landingLeave', 1)
        })
    }

    update()
    {
        this.localTime.value += this.game.ticker.deltaScaled * 0.1
    }
}

/**
 * Find the connected components (over the triangle/vertex graph) of an
 * indexed BufferGeometry. Cheap pass: only computes triangle groups, centers
 * and volumes - no sub-geometries are built yet (a fragmented/voxelised mesh
 * can have tens of thousands of components, too many to turn into physics
 * objects directly - see clusterComponents).
 *
 * `matrix` is the mesh's own local transform (position/rotation/scale) -
 * each mesh in the source file is authored with its own offset (e.g. two
 * separate text objects stacked via node position, not baked into the raw
 * vertex data), so positions must go through it to land in a shared space.
 */
function getConnectedComponents(geometry, matrix)
{
    const index = geometry.index.array
    const positionAttribute = geometry.attributes.position
    const vertexCount = positionAttribute.count

    // Union-Find over vertex indices, unioned per triangle
    const parent = new Int32Array(vertexCount)
    for(let i = 0; i < vertexCount; i++)
        parent[i] = i

    const find = (x) =>
    {
        while(parent[x] !== x)
        {
            parent[x] = parent[parent[x]]
            x = parent[x]
        }
        return x
    }
    const union = (a, b) =>
    {
        const rootA = find(a)
        const rootB = find(b)
        if(rootA !== rootB)
            parent[rootA] = rootB
    }

    for(let i = 0; i < index.length; i += 3)
    {
        union(index[i], index[i + 1])
        union(index[i + 1], index[i + 2])
    }

    // Group triangles by root
    const triangleIndicesByRoot = new Map()
    for(let i = 0; i < index.length; i += 3)
    {
        const root = find(index[i])
        let list = triangleIndicesByRoot.get(root)
        if(!list)
        {
            list = []
            triangleIndicesByRoot.set(root, list)
        }
        list.push(index[i], index[i + 1], index[i + 2])
    }

    // Center/volume per component
    const box = new THREE.Box3()
    const tempVector = new THREE.Vector3()
    const components = []
    for(const triangleIndices of triangleIndicesByRoot.values())
    {
        box.makeEmpty()
        for(const vertexIndex of triangleIndices)
        {
            tempVector.set(
                positionAttribute.getX(vertexIndex),
                positionAttribute.getY(vertexIndex),
                positionAttribute.getZ(vertexIndex)
            )
            tempVector.applyMatrix4(matrix)
            box.expandByPoint(tempVector)
        }
        const center = box.getCenter(new THREE.Vector3())
        const size = box.getSize(new THREE.Vector3())
        const volume = Math.max(size.x * size.y * size.z, 0.0001)

        components.push({ triangleIndices, center, volume })
    }

    return components
}

/**
 * Cap a (potentially huge) list of raw components down to at most
 * `maxPieces` clusters: keeps the biggest components as anchors and merges
 * every smaller one into its nearest anchor by center distance.
 */
function clusterComponents(components, maxPieces)
{
    if(components.length <= maxPieces)
        return components.map((component) => [component])

    const sorted = [...components].sort((a, b) => b.volume - a.volume)
    const anchors = sorted.slice(0, maxPieces)
    const clusters = anchors.map((anchor) => [anchor])

    for(const component of sorted.slice(maxPieces))
    {
        let nearestIndex = 0
        let nearestDistance = Infinity
        for(let i = 0; i < anchors.length; i++)
        {
            const distance = component.center.distanceToSquared(anchors[i].center)
            if(distance < nearestDistance)
            {
                nearestDistance = distance
                nearestIndex = i
            }
        }
        clusters[nearestIndex].push(component)
    }

    return clusters
}

/**
 * Build a single re-centered, non-indexed BufferGeometry from a cluster of
 * raw components (each carrying a reference to its source mesh). Positions
 * are baked through each mesh's own local matrix (see getConnectedComponents)
 * so pieces from different source meshes land in the same shared space.
 * Normals are always recomputed, since baking a non-uniform mesh scale (the
 * source file has one) into copied normals would be wrong.
 */
function buildPieceGeometry(cluster)
{
    const positions = []
    const tempVector = new THREE.Vector3()

    for(const component of cluster)
    {
        const positionAttribute = component.mesh.geometry.attributes.position

        for(const vertexIndex of component.triangleIndices)
        {
            tempVector.set(
                positionAttribute.getX(vertexIndex),
                positionAttribute.getY(vertexIndex),
                positionAttribute.getZ(vertexIndex)
            )
            tempVector.applyMatrix4(component.mesh.matrix)
            positions.push(tempVector.x, tempVector.y, tempVector.z)
        }
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))

    const box = new THREE.Box3().setFromBufferAttribute(geometry.attributes.position)
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    geometry.translate(- center.x, - center.y, - center.z)
    geometry.computeVertexNormals()

    const volume = Math.max(size.x * size.y * size.z, 0.001)

    return { geometry, localCenter: center, size, volume }
}
