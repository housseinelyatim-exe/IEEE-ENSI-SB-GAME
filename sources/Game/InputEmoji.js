import emojisData from '../data/emojis.js'
import { Events } from './Events.js'

export class InputEmoji
{
    constructor(element)
    {
        // Setup
        this.element = element
        this.buttonElement = this.element.querySelector('.js-flag-button')
        this.currentElement = this.buttonElement.querySelector('.js-flag')
        this.selectElement = this.element.querySelector('.js-flag-select')
        this.closeElement = this.element.querySelector('.js-flag-close')
        this.searchElement = this.element.querySelector('.js-flag-search')
        this.removeElement = this.element.querySelector('.js-flag-remove')
        this.noResultElement = this.element.querySelector('.js-no-result')
        this.scrollerElement = this.element.querySelector('.js-scroller')

        this.events = new Events()
        this.inDOM = false
        this.isOpen = false
        this.emojis = new Map()
        this.emoji = null

        this.setEmojis()
        this.setSearch()

        // DOM events
        this.removeElement.addEventListener('click', (event) =>
        {
            event.preventDefault()
            this.select(null)
        })

        this.buttonElement.addEventListener('click', (event) =>
        {
            event.preventDefault()
            this.open()
        })

        this.closeElement.addEventListener('click', (event) =>
        {
            event.preventDefault()
            this.close()
        })

        // Remembered emoji
        const localEmoji = localStorage.getItem('leaderboardEmoji')
        if(localEmoji && this.emojis.has(localEmoji))
        {
            const emoji = this.emojis.get(localEmoji)
            this.emoji = emoji
            this.currentElement.textContent = emoji.symbol
            this.buttonElement.classList.add('has-flag')
        }
    }

    setEmojis()
    {
        for(const [ symbol, terms ] of emojisData)
        {
            const element = document.createElement('div')
            element.classList.add('choice')
            element.innerHTML = /* html */`
                <span class="flag emoji-choice">${symbol}</span>
                <span class="label">${terms}</span>
            `

            const emoji = {}
            emoji.element = element
            emoji.terms = terms
            emoji.symbol = symbol

            emoji.element.addEventListener('click', () =>
            {
                this.select(emoji)
            })

            this.emojis.set(symbol, emoji)
        }
    }

    setSearch()
    {
        const searchEmoji = (value) =>
        {
            const sanatizedValue = value.trim()
            let found = false

            // Empty search => All emojis
            if(sanatizedValue === '')
            {
                found = true
                this.emojis.forEach((emoji) =>
                {
                    emoji.element.style.display = 'block'
                })
            }

            // Non-empty search => Search each terms
            else
            {
                this.emojis.forEach((emoji) =>
                {
                    if(emoji.terms.match(new RegExp(sanatizedValue, 'i')))
                    {
                        found = true
                        emoji.element.style.display = 'block'
                    }
                    else
                    {
                        emoji.element.style.display = 'none'
                    }
                })
            }

            // No result
            if(!found)
                this.noResultElement.classList.add('is-visible')
            else
                this.noResultElement.classList.remove('is-visible')
        }

        this.searchElement.addEventListener('input', () =>
        {
            searchEmoji(this.searchElement.value)
        })
    }

    addToDOM()
    {
        this.emojis.forEach((emoji) =>
        {
            this.scrollerElement.appendChild(emoji.element)
        })

        this.inDOM = true
    }

    open()
    {
        // Already
        if(this.isOpen)
            return

        // Not yet in DOM > Add
        if(!this.inDOM)
            this.addToDOM()

        this.isOpen = true
        this.selectElement.classList.add('is-visible')
        this.searchElement.focus()

        if(this.emoji)
            this.scrollerElement.scrollTop = this.emoji.element.offsetTop - 15
    }

    close()
    {
        // Already
        if(!this.isOpen)
            return

        this.isOpen = false
        this.selectElement.classList.remove('is-visible')
    }

    select(emoji = null)
    {
        // Selected an emoji
        if(emoji)
        {
            this.emoji = emoji
            this.currentElement.textContent = emoji.symbol
            this.buttonElement.classList.add('has-flag')
            localStorage.setItem('leaderboardEmoji', emoji.symbol)
        }

        // Selected no emoji
        else
        {
            this.emoji = null
            this.currentElement.textContent = ''
            this.buttonElement.classList.remove('has-flag')
            localStorage.removeItem('leaderboardEmoji')
        }

        // Trigger event
        this.events.trigger('change', [ emoji ])

        this.close()
    }
}
