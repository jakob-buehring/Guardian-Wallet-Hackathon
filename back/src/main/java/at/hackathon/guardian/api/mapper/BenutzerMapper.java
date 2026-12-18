package at.hackathon.guardian.api.mapper;

import at.hackathon.guardian.api.model.BenutzerResponse;
import at.hackathon.guardian.db.model.Benutzer;
import org.mapstruct.Mapper;

@Mapper(componentModel = "spring")
public interface BenutzerMapper {

    BenutzerResponse toDto(Benutzer benutzer);
}
