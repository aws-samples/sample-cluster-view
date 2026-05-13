import * as React from "react";
import {useEffect, useState} from "react";
import {Button, Header, Autosuggest, SpaceBetween} from "@cloudscape-design/components";
import {Endpoint, sendRequest, handleResponse} from "../../utils/api";
import {useAuth} from "react-oidc-context";
import {useClusterDataStore} from "../../data_store/clusterDataStore.ts";
import {buildColumnDefinitions, FILTERING_PROPERTIES, TEXTS} from "./table_config";
import {CollectionsTable} from "../../reusable_components/filteredTable/collectionsTable";
import {REGIONS} from "./regions.js"


export const Home = () => {
    const auth = useAuth();

    const clusterDataStore = useClusterDataStore();
    const clusters = useClusterDataStore((s) => s.items);
    const [isLoading, setIsLoading] = useState(false);
    const [selectedRegion, setSelectedRegion] = useState(REGIONS[0].value);

    const COLUMN_DEFINITIONS = buildColumnDefinitions(selectedRegion);

    useEffect(() => {
        if (clusters.length === 0) listClusters();
    }, []);

    function listClusters() {
        if (isLoading) return;

        setIsLoading(true);

        sendRequest(Endpoint.listClusters(auth.user.id_token, selectedRegion))
            .then(handleResponse)
            .then(response =>
                clusterDataStore.setMany(response)
            )
            .catch((error) => {console.error(error.message)})
            .finally(() => setIsLoading(false));
    }

    function isRegionValid() {
        for (const region of REGIONS) {
            if (region.value === selectedRegion) return true;
        }

        return false
    }

    return (
        <CollectionsTable
            data={clusters}
            loading={isLoading && clusters.length === 0}
            texts={TEXTS}
            columnDefinitions={COLUMN_DEFINITIONS}
            filteringProperties={FILTERING_PROPERTIES}
            sortingColumn={COLUMN_DEFINITIONS[0]}
            variant={'full-page'}
            stickyHeader={true}
            stripedRows={false}
            resizableColumns={false}
            header={
                <Header
                    variant="h1"
                    counter={'(' + clusters.length + ')'}
                    description={'On this page, you can view all ECS clusters in the selected region. Click a cluster name to visualise it.'}
                    actions={
                        <SpaceBetween direction="horizontal" size="xs">
                            <Button
                                loading={isLoading}
                                iconName="search"
                                disabled={isLoading || !isRegionValid()}
                                onClick={() => listClusters(selectedRegion)}
                            >
                                Search
                            </Button>
                            <Autosuggest
                                disabled={isLoading}
                                value={selectedRegion}
                                onChange={({ detail }) =>
                                    setSelectedRegion(detail.value)
                                }
                                options={REGIONS}
                                placeholder={'Select a region'}
                            />
                        </SpaceBetween>
                    }
                >
                    ECS clusters
                </Header>
            }
        />
    );
}
