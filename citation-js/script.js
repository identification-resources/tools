(async function () {
    const search = new URLSearchParams(window.location.search)
    const source = search.get('source')

    if (!source) {
        return
    }

    document.getElementById('form-source').value = source

    const Cite = require('citation-js')

    function formatDate (date) {
        const { 'date-parts': range } = date

        return range.map(parts => parts.map((part, i) => part.toString().padStart(i === 0 ? 1 : 2, '0')).join('-')).join('/')
    }

    function getValues (data) {
        return Object.values({
            title: data.title,
            author: data.author ? data.author.map(author => Cite.get.name(author)) : null,
            url: data.URL
                ? data.URL.replace(/^https?:\/\/(dx\.|www\.)?doi\.org\//, 'https://doi.org/')
                : (data.DOI ? `https://doi.org/${data.DOI}` : null),
            fulltext_url: null,
            archive_url: null,
            entry_type: data.type === 'webpage' ? 'online' : 'print',
            date: data.issued ? formatDate(data.issued) : null,
            publisher: data.publisher,
            description: data.abstract ? data.abstract.replace(/<\/?jats:.+?>/g, '') : null,
            series: data['container-title'],
            ISSN: data.ISSN,
            ISBN: data.ISBN,
            DOI: data.DOI,
            QID: data.custom?.QID ?? null,
            volume: data.volume,
            issue: data.issue,
            pages: data.page,
            edition: data.edition,
            language: data.language ?? 'en'
        })
    }

    const $output = document.getElementById('output')

    await Cite.async(source)
        .then(data => data.format('data', { format: 'object' }))
        .then(data => {
            console.log(source, data)

            if (data.length === 0) {
                throw new Error('No sources found')
            } else if (data.length > 1) {
                throw new Error('Please provide a single source at a time')
            }

            const values = getValues(data[0])
            const children = $output.children
            for (let i = 0; i < values.length; i++) {
                children.item(i).textContent = values[i] ?? ''
            }
        })
        .catch(error => {
            const $div = document.createElement('div')
            $div.classList.add('alert')
            $div.setAttribute('style', 'margin: 0.5em 0;')
            $div.textContent = `Error: ${error.message}`
            $output.closest('.table').after($div)
        })

    document.getElementById('output-copy').addEventListener('click', function () {
        const row = [...document.getElementById('output').children]
        navigator.clipboard.writeText(row.map(cell => cell.textContent).join('\t'))
    })
})()
