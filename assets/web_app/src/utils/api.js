export class Endpoint {
    constructor(path, headers={}, body={}, method='GET') {
        this.url = process.env.REACT_APP_API_URL + path
        this.method = method
        this.body = body
        this.headers = headers
    }

    static listClusters(token, region) {
        const params = new URLSearchParams({
            region: region,
        });

        return new Endpoint('/clusters?' + params.toString(),
            {'Authorization': token, 'x-api-key': process.env.REACT_APP_API_KEY}
        )
    }

    static bootstrapClusterView(token, cluster, region) {
        const params = new URLSearchParams({
            region: region,
        });

        return new Endpoint(`/clusters/${cluster}?` + params.toString(),
            {'Authorization': token, 'x-api-key': process.env.REACT_APP_API_KEY}
        )
    }
}

export const sendRequest = (endpoint) => {
    return fetch(endpoint.url, {
        method: endpoint.method,
        headers: endpoint.headers,
        body: endpoint.method === "GET"? null : JSON.stringify(endpoint.body)
    })
}

export const handleResponse = (response) => {
    if (!response.ok) {
        return response.json()
            .catch(() => {
                throw new Error(response.status);
            })
            .then(({message}) => {
                throw new Error(message || response.status);
            });
    }

    return response.json();
}
