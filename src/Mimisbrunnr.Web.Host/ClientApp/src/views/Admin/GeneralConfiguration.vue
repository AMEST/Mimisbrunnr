<template>
  <b-container fluid class="h-100vh admin-content">
    <b-container>
    <Menu activeMenuItem="General" />
    <b-card :title="$t('admin.general.title')" class="admin-general-card">
      <b-card-text>
        <br />
        <b-form-group
          :description="$t('admin.general.fields.title.description')"
          :label="$t('admin.general.fields.title.label')"
        >
          <b-form-input v-model="info.title" trim></b-form-input>
        </b-form-group>
        <br />
        <b-form-group
          :description="$t('admin.general.fields.headerColor.description')"
          :label="$t('admin.general.fields.headerColor.label')"
        >
          <b-form-input v-model="info.headerColor" type="color"></b-form-input>
        </b-form-group>
        <b-form-group
          :description="$t('admin.general.fields.headerTextColor.description')"
          :label="$t('admin.general.fields.headerTextColor.label')"
        >
          <b-form-input v-model="info.headerTextColor" type="color"></b-form-input>
        </b-form-group>
        <b-form-group
          :description="$t('admin.general.fields.themeColor.description')"
          :label="$t('admin.general.fields.themeColor.label')"
        >
          <b-form-input v-model="info.themeColor" type="color"></b-form-input>
        </b-form-group>
        <b-form-group
          :description="$t('admin.general.fields.backgroundColor.description')"
          :label="$t('admin.general.fields.backgroundColor.label')"
        >
          <b-form-input v-model="info.backgroundColor" type="color"></b-form-input>
        </b-form-group>
        <br />
        <b-form-group
          :label="$t('admin.general.fields.anonymous.label')"
          :description="$t('admin.general.fields.anonymous.description')"
        >
          <b-form-checkbox v-model="info.allowAnonymous" switch>
            &nbsp;{{ $t("admin.general.fields.anonymous.content") }}
          </b-form-checkbox>
        </b-form-group>
        <b-form-group
          :label="$t('admin.general.fields.autoUserCreation.label')"
          :description="$t('admin.general.fields.autoUserCreation.description')"
        >
          <b-form-checkbox v-model="info.userAutoCreation" switch>
            &nbsp;{{ $t("admin.general.fields.autoUserCreation.content") }}
          </b-form-checkbox>
        </b-form-group>
        <b-form-group
          :label="$t('admin.general.fields.markdown.label')"
          :description="$t('admin.general.fields.markdown.description')"
        >
          <b-form-checkbox v-model="info.allowHtml" switch>
            &nbsp;{{ $t("admin.general.fields.markdown.content") }}
          </b-form-checkbox>
        </b-form-group>
        <b-form-group
          :label="$t('admin.general.fields.swagger.label')"
          :description="$t('admin.general.fields.swagger.description')"
        >
          <b-form-checkbox v-model="info.swaggerEnabled" switch>
            &nbsp;{{ $t("admin.general.fields.swagger.content") }}
          </b-form-checkbox>
        </b-form-group>
        <b-form-group
          :label="$t('admin.general.fields.mcp.label')"
          :description="$t('admin.general.fields.mcp.description')"
        >
          <b-form-checkbox v-model="info.mcpEnabled" switch>
            &nbsp;{{ $t("admin.general.fields.mcp.content") }}
          </b-form-checkbox>
        </b-form-group>
        <br />
        <b-form-group
          :label="$t('admin.general.fields.customCss.label')"
          :description="$t('admin.general.fields.customCss.description')"
        >
          <b-form-textarea
            size="sm"
            :placeholder="$t('admin.general.fields.customCss.placeholder')"
            v-model="info.customCss"
            rows="5"
            max-rows="8"
          ></b-form-textarea>
        </b-form-group>
        <br />
        <b-form-group
          :label="$t('admin.general.fields.customHome.label')"
          :description="$t('admin.general.fields.customHome.description')"
        >
          <b-form-checkbox switch v-model="info.customHomepageEnabled">
            &nbsp;{{ $t("admin.general.fields.customHome.switch") }}
          </b-form-checkbox>
          <b-form-select
            v-model="info.customHomepageSpaceKey"
            :options="spaces"
            class="mr-3 mt-2"
            :disabled="!info.customHomepageEnabled"
          >
            <b-form-select-option :value="null" disabled>
            -- {{ $t("admin.general.fields.customHome.select") }} --
            </b-form-select-option>
          </b-form-select>
        </b-form-group>
      </b-card-text>
      <br />
      <b-button @click="save" variant="primary" size="sm">
        {{ $t("admin.general.save") }}
      </b-button>
    </b-card>
    </b-container>
  </b-container>
</template>

<script>
import Menu from "@/components/admin/Menu.vue";
import http from "@/services/http";
import ProfileService from "@/services/profileService";
export default {
  name: "GeneralConfiguration",
  components: {
    Menu,
  },
  data: () => ({
    info: {
      title: "",
      headerColor: "#1974d9",
      headerTextColor: "#ffffff",
      themeColor: "#f4f5f7",
      backgroundColor: "#f4f5f7",
      allowAnonymous: false,
      allowHtml: true,
      userAutoCreation: true,
      swaggerEnabled: true,
      mcpEnabled: false,
      customCss: "",
      customHomepageEnabled: false,
      customHomepageSpaceKey: null,
    },
    spaces: [],
  }),
  methods: {
    save: async function () {
      await http.put("/api/admin/applicationConfiguration", this.info);
      window.location.reload();
    },
  },
  mounted: async function () {
    document.title = `${this.$store.state.application.info.title}`;
    if (!ProfileService.isAdmin()) {
      this.$router.push("/error/unauthorized");
      return;
    }
    var spacesRequest = await http.get("/api/space");
    for (let spaceIndex in spacesRequest.data) {
      if (spacesRequest.data[spaceIndex].type != "Public") continue;
      this.spaces.push({
        value: spacesRequest.data[spaceIndex].key,
        text: `${spacesRequest.data[spaceIndex].name} (${spacesRequest.data[spaceIndex].key})`,
      });
    }
    var configurationRequest = await http.get(
      "/api/admin/applicationConfiguration"
    );
    this.info = configurationRequest.data;
  },
};
</script>

<style scoped>
.admin-content {
  overflow-y: auto;
}

.admin-general-card {
  border-top: unset !important;
  border-top-left-radius: unset !important;
  border-top-right-radius: unset !important;
  text-align: right;
}

.admin-general-card .card-title {
  text-align: left;
}

.admin-general-card p {
  text-align: left;
}

@media (min-width: 440px) {
    .admin-general-card .card-body {
    margin: 1.25rem 1.25rem 1.25rem 1.25rem;
    }
}
</style>