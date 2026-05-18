package ctf.nobility.model;

public class NobilityUser {
    private String username;
    private String role;

    // Manual Constructor
    public NobilityUser(String username, String role) {
        this.username = username;
        this.role = role;
    }

    public NobilityUser() {}

    // Manual Getters
    public String getUsername() { return username; }
    public String getRole() { return role; }

    public boolean isAdmin() {
        return "nobility_admin".equalsIgnoreCase(role);
    }

    public boolean isHunter() {
        return "hunter".equalsIgnoreCase(role) || isAdmin();
    }

    public boolean isArchivist() {
        return "archivist".equalsIgnoreCase(role) || isAdmin();
    }
}