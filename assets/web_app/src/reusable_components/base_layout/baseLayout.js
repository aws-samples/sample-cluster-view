import {AppLayoutToolbar, BreadcrumbGroup, TextContent, TopNavigation} from "@cloudscape-design/components";
import {signOutRedirect} from "../../utils/session";
import {useAuth} from "react-oidc-context";
import {useNavigate, Outlet} from "react-router-dom";
import logo from "./logo192.png";


export const BaseLayout = (props) => {
    const auth = useAuth();
    const navigate = useNavigate();

    async function handleButtonClick(event) {
        if (event.detail.id === 'signout') {
            await signOutRedirect();
        }
    }

    function buildBreadcrumbs() {
        const paths = window.location.hash.split('/')
        let items = []

        for (let path of paths) {
            if (path !== 'clusters' && path !== '#' && path !== '') {
                items.push({text: 'Clusters', href: '/'})
                items.push({text: path.split('?')[0], href: `/clusters/${path}`})
            }
        }

        if (items.length > 0) {
            return (
                <BreadcrumbGroup
                    items={items}
                    onFollow={e => {
                        e.preventDefault();
                        navigate(e.detail.href);
                    }}
                />
            )
        }

        return null
    }

    return (
        <>
            <div id="h" style={{position: 'sticky', top: 0, zIndex: 1002}}>
                <TopNavigation
                    identity={{
                        href: '#',
                        title: (
                            <TextContent>
                                <h4>Cluster view</h4>
                            </TextContent>
                        ),
                        logo: {src: logo},
                    }}
                    utilities={[
                        {
                            type: 'menu-dropdown',
                            text: auth.user.profile.email,
                            iconName: 'user-profile',
                            onItemClick: handleButtonClick,
                            items: [
                                {
                                    id: 'signout',
                                    text: 'Sign out',
                                }
                            ],
                        },
                    ]}
                />
            </div>
            <AppLayoutToolbar
                headerSelector={'#h'}
                navigationHide={true}
                toolsHide={true}
                breadcrumbs={buildBreadcrumbs()}
                content={<Outlet/>}
                {...props}
            />
        </>
    )
}
