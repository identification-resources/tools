(async function () {
    async function fetchJson (...args) {
        return fetch(...args).then(response => response.json())
    }

    document.getElementById('form-name').addEventListener('paste', function (event) {
        event.preventDefault()

        const text = event.clipboardData.getData('text')
        const normalized = text.replace(/\s*[^\w\s]+\s*/g, '\n').trim() + '\n'

        const { value, selectionStart, selectionEnd } = event.target
        event.target.value = value.slice(0, selectionStart) + normalized + value.slice(selectionEnd)
        event.target.setSelectionRange(selectionStart + normalized.length, selectionStart + normalized.length)
    })

    const search = new URLSearchParams(window.location.search)
    const ancestor = search.get('ancestor')
    const names = search.get('name')

    if (!names) {
        return
    }

    const normalizedNames = names.trim().replace(/\r/g, '').replace(/\n\n+/g, '\n')

    document.getElementById('form-ancestor').value = ancestor
    document.getElementById('form-name').textContent = normalizedNames

    const dataSources = [11, 13]
    const { names: results } = await fetchJson('https://verifier.globalnames.org/api/v1/verifications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nameStrings: normalizedNames.split(/\n/g), dataSources })
    })

    console.log(results)

    for (const dataSource of dataSources) {
        const children = []
        const excludedChildren = []
        const missingChildren = []
        const classifications = []

        const $output = document.getElementById(`output-${dataSource}`)

        for (const taxon of results) {
            const matches = taxon.bestResults ?? (taxon.bestResult ? [taxon.bestResult] : [])
            let matched = false

            for (const match of matches) {
                if (match.dataSourceId !== dataSource) {
                    continue
                }

                matched = true

                if (!match.classificationPath.split('|').includes(ancestor)) {
                    excludedChildren.push(taxon.name)
                    continue
                }

                children.push(match.recordId.split('|')[0])
                classifications.push(match.classificationIds.split('|'))

                break
            }

            if (!matched) {
                missingChildren.push(taxon.name)
            }
        }

        const childList = sortAlphanumerically(removeDuplicates(children)).join('; ')
        // TODO common prefix?
        const classification = classifications.length ? classifications[0].slice(0, -1).join('; ') : ''

        $output.textContent = childList + '\t' + classification

        if (excludedChildren.length) {
            const $div = document.createElement('div')
            $div.classList.add('alert')
            $div.setAttribute('style', 'margin-bottom: 0.5em;')
            $div.textContent = `Matches excluded for: ${removeDuplicates(excludedChildren).join(', ')}`
            $output.after($div)
        }

        if (missingChildren.length) {
            const $div = document.createElement('div')
            $div.classList.add('alert')
            $div.setAttribute('style', 'margin-bottom: 0.5em;')
            $div.textContent = `No matches for: ${removeDuplicates(missingChildren).join(', ')}`
            $output.after($div)
        }
    }

    function removeDuplicates (array) {
        return array.filter((v, i, a) => a.indexOf(v) === i)
    }

    function sortAlphanumerically (array) {
        return array.sort((a,b)=>parseInt(a, 36) - parseInt(b, 36))
    }

    for (const $button of document.querySelectorAll('button[data-for]')) {
        $button.addEventListener('click', function (event) {
            const text = document.getElementById(event.target.dataset.for).textContent
            navigator.clipboard.writeText(text)
        })
    }
})()
