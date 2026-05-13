import {
    Box,
    Button,
    Flashbar,
    Header,
    SpaceBetween, Spinner, TextFilter,
} from "@cloudscape-design/components";
import {useParams, useSearchParams} from "react-router-dom";
import {useClusterDataStore} from "../../data_store/clusterDataStore.ts";
import {useEffect, useState} from "react";
import {Endpoint, handleResponse, sendRequest} from "../../utils/api";
import {useAuth} from "react-oidc-context";
import {ClusterStatus} from "../../utils/clusterUtils";
import {ContainerInstance} from "./cluster_components";

const ClusterLoadingErrorFlashbar = ({message, onRetry}) => (
    <Flashbar items={
        [
            {
                type: "error",
                header: 'Failed to load cluster resources',
                content: message,
                action: <Button onClick={onRetry}>Retry</Button>,
                dismissible: false,
                id: "loading_cluster_error"
            }
        ]
    } />
)

const LoadingState = () => (
    <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100%',
    }}>
        <SpaceBetween direction={'horizontal'} size={'xs'} alignItems={'center'}>
            <Spinner variant={'normal'}/>
            <Box color={'text-body-secondary'}>Retrieving cluster resources...</Box>
        </SpaceBetween>
    </div>
)

const Filtering = ({disabled, onChange}) => {
    const [filteringText, setFilteringText] = useState("");

    return (
        <TextFilter
            disabled={disabled}
            filteringText={filteringText}
            onChange={({ detail }) => {
                setFilteringText(detail.filteringText);
                onChange(detail.filteringText)
            }}
            filteringAriaLabel="Filter tasks by container name"
            filteringPlaceholder="Filter tasks by container name"
        />
    )
}

export const ClusterView = () => {
    const clusterName = useParams()['name']
    const [searchParams] = useSearchParams()
    const region = searchParams.get("region");
    const auth = useAuth();
    const [loading, setLoading] = useState(false);
    const [loadingError, setLoadingError] = useState(false);

    const clusterDataStore = useClusterDataStore();
    const cluster = useClusterDataStore((s) => s.getById(clusterName));

    useEffect(() => {
        if (cluster?.containerInstances == null) bootstrapClusterView()
    }, [])

    function bootstrapClusterView() {
        if (loading) return

        setLoading(true);
        setLoadingError(false);

        sendRequest(Endpoint.bootstrapClusterView(auth.user.id_token, clusterName, region))
            .then(handleResponse)
            .then(response => clusterDataStore.upsertItem(response))
            .catch(_ => setLoadingError(true))
            .finally(() => setLoading(false));
    }

    function onFilteringTextChanged(filteringText) {
        // Reset before re-evaluating
        document.querySelectorAll('[data-resource-type="task"]').forEach(el => {
            el.classList.remove('task-filter-no-match')
        })

        document.querySelectorAll('[data-resource-type="task"]').forEach(el => {
            const containers = JSON.parse(el.dataset.containers ?? '[]')
            const matches = containers.some(name =>
                name.toLowerCase().includes(filteringText.toLowerCase().trim())
            )

            if (!matches) el.classList.add('task-filter-no-match')
        })
    }

    return <SpaceBetween direction={'vertical'} size={'l'}>
        <Header
            variant={'h1'}
            description={'View task placement across the cluster — each box represents a container instance or Fargate node. Hover over any component for more details.'}
            actions={
                <SpaceBetween direction={'horizontal'} size={'s'}>
                    <Button external={true} href={`https://${region}.console.aws.amazon.com/ecs/v2/clusters/${clusterName}/infrastructure`}>View in console</Button>
                    <Button iconName={'refresh'} loading={loading} onClick={bootstrapClusterView}/>
                </SpaceBetween>
            }
            info={cluster &&
                <ClusterStatus statusStr={cluster.status}/>
            }
        >
            {cluster?.clusterName ?? clusterName}
        </Header>

        {loadingError &&
            <ClusterLoadingErrorFlashbar onRetry={bootstrapClusterView} />
        }

        <Filtering
            disabled={loading}
            onChange={onFilteringTextChanged}
        />

        {loading && cluster?.containerInstances == null &&
            <LoadingState/>
        }

        <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gridAutoRows: '1fr',        // equal height rows
            gap: '20px',
            alignItems: 'stretch',      // cards fill the row height
        }}>
            {(cluster?.containerInstances ?? []).map(node => (
                <ContainerInstance item={node}/>
            ))}
        </div>
    </SpaceBetween>
}