import ServerRoutes from "@/constants/server-routes";
import AxiosInstance from "@/lib/axios/api-client";

import { useQuery } from "@tanstack/react-query";

type PlatformRegion = {
  id: string;
  cloud: string;
  region: string;
  label: string;
  enabled: boolean;
};

const fetchPlatformRegions = async (cloud: string) => {
  const { data } = await AxiosInstance.get<{ regions: PlatformRegion[] }>(
    ServerRoutes.platform.regions(cloud),
  );
  return data?.regions ?? [];
};

export default function useFetchPlatformRegions(
  cloud = "azure",
  enabled = true,
) {
  return useQuery({
    queryKey: ["PlatformRegions", cloud],
    queryFn: () => fetchPlatformRegions(cloud),
    staleTime: 60_000,
    enabled: enabled && Boolean(cloud),
  });
}
