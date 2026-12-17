import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link, useLocation, useParams } from "react-router-dom";

function buildOrgUrl(orgId: string | undefined, url: string) {
  const clean = url.replace(/^\/+/, "");
  return clean ? `/org/${orgId}/${clean}` : `/org/${orgId}`;
}

export function NavMain({
  items,
}: {
  items: {
    title: string;
    url: string;
    icon?: React.ReactNode;
    items?: {
      title: string;
      url: string;
    }[];
  }[];
}) {
  const { pathname, search } = useLocation();
  const { orgId } = useParams();
  const relativePath = "/" + pathname.split("/").slice(3).join("/");
  const normalizedPath = relativePath.replace(/\/+$/, "") || "/";
  const currentWithSearch = `${normalizedPath}${search}`;

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Platform</SidebarGroupLabel>

      <SidebarMenu>
        {items.map((item) => {
          const itemNormalized = item.url.replace(/\/+$/, "") || "/";
          const isActive =
            normalizedPath === itemNormalized ||
            (itemNormalized !== "/" && normalizedPath.startsWith(`${itemNormalized}/`)) ||
            item.items?.some((sub) => {
              const subBase = sub.url.split("?")[0];
              return currentWithSearch === sub.url || normalizedPath === subBase;
            });

          if (!item.items || item.items.length === 0) {
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton asChild isActive={isActive}>
                  <Link to={buildOrgUrl(orgId, item.url)}>
                    {item.icon}
                    <span>{item.title}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          }

          return (
            <Collapsible key={item.title} defaultOpen={isActive} className="group/collapsible">
              <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton tooltip={item.title} isActive={isActive}>
                    {item.icon}
                    <span>{item.title}</span>

                    <HugeiconsIcon
                      icon={ArrowRight01Icon}
                      strokeWidth={2}
                      className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
                    />
                  </SidebarMenuButton>
                </CollapsibleTrigger>

                <CollapsibleContent>
                  <SidebarMenuSub>
                    {item.items.map((subItem) => {
                      const hasQuery = subItem.url.includes("?");
                      const isSubActive = hasQuery
                        ? currentWithSearch === subItem.url
                        : normalizedPath === subItem.url && !search;

                      return (
                        <SidebarMenuSubItem key={subItem.title}>
                          <SidebarMenuSubButton asChild isActive={isSubActive}>
                            <Link to={buildOrgUrl(orgId, subItem.url)}>
                              <span>{subItem.title}</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      );
                    })}
                  </SidebarMenuSub>
                </CollapsibleContent>
              </SidebarMenuItem>
            </Collapsible>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
