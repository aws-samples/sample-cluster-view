import {Navigate, Route, Routes} from "react-router-dom"
import {BaseLayout} from "../reusable_components/base_layout/baseLayout";
import {Home} from "../sections/home";
import {ClusterView} from "../sections/cluster_view";

export const PageRouter = () => {
    return (
        <Routes>
            <Route element={<BaseLayout disableContentPaddings={true} />}>
                <Route path="*" element={<Navigate to="/" replace />} />
            </Route>

            <Route element={<BaseLayout />}>
                <Route path="/" element={<Home/>} />
                <Route path="/clusters/:name" element={<ClusterView/>} />
            </Route>
        </Routes>
    )
}
